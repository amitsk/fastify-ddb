import * as cdk from "aws-cdk-lib";
import * as cloudwatch from "aws-cdk-lib/aws-cloudwatch";
import * as cloudwatchActions from "aws-cdk-lib/aws-cloudwatch-actions";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as ecs from "aws-cdk-lib/aws-ecs";
import * as ecsPatterns from "aws-cdk-lib/aws-ecs-patterns";
import * as elbv2 from "aws-cdk-lib/aws-elasticloadbalancingv2";
import * as logs from "aws-cdk-lib/aws-logs";
import * as sns from "aws-cdk-lib/aws-sns";
import * as acm from "aws-cdk-lib/aws-certificatemanager";
import { Construct } from "constructs";
import type { EnvironmentConfig } from "./config.js";

export interface FargateStackProps extends cdk.StackProps {
    config: EnvironmentConfig;
}

export class FargateStack extends cdk.Stack {
    constructor(scope: Construct, id: string, props: FargateStackProps) {
        super(scope, id, props);

        const { config } = props;

        // DynamoDB table owned by this stack
        const table = new dynamodb.Table(this, "SkiLiftsTable", {
            tableName: config.dynamoDbTableName,
            partitionKey: { name: "Lift", type: dynamodb.AttributeType.STRING },
            sortKey: { name: "Metadata", type: dynamodb.AttributeType.STRING },
            billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
            removalPolicy:
                config.environmentName === "prod"
                    ? cdk.RemovalPolicy.RETAIN
                    : cdk.RemovalPolicy.DESTROY,
            pointInTimeRecoverySpecification: {
                pointInTimeRecoveryEnabled: config.environmentName === "prod",
            },
        });

        table.addGlobalSecondaryIndex({
            indexName: "SkiLiftsByRiders",
            partitionKey: { name: "Lift", type: dynamodb.AttributeType.STRING },
            sortKey: {
                name: "TotalUniqueLiftRiders",
                type: dynamodb.AttributeType.NUMBER,
            },
            projectionType: dynamodb.ProjectionType.ALL,
        });

        // Lookup existing VPC
        const vpc = ec2.Vpc.fromLookup(this, "Vpc", {
            isDefault: false,
            tags: config.vpcLookupTags,
        });

        const cluster = new ecs.Cluster(this, "Cluster", {
            vpc,
            clusterName: `fastify-ddb-${config.environmentName}`,
            containerInsightsV2:
                config.environmentName === "prod"
                    ? ecs.ContainerInsights.ENABLED
                    : ecs.ContainerInsights.DISABLED,
        });

        const logGroup = new logs.LogGroup(this, "LogGroup", {
            logGroupName: `/ecs/fastify-ddb-${config.environmentName}`,
            retention:
                config.environmentName === "prod"
                    ? logs.RetentionDays.ONE_MONTH
                    : logs.RetentionDays.ONE_WEEK,
            removalPolicy: cdk.RemovalPolicy.DESTROY,
        });

        const taskDefinition = new ecs.FargateTaskDefinition(this, "TaskDef", {
            memoryLimitMiB: config.memory,
            cpu: config.cpu,
            family: `fastify-ddb-${config.environmentName}`,
        });

        table.grantReadWriteData(taskDefinition.taskRole);

        const container = taskDefinition.addContainer("AppContainer", {
            image: ecs.ContainerImage.fromAsset("..", {
                file: "Dockerfile",
            }),
            logging: ecs.LogDrivers.awsLogs({
                streamPrefix: "fastify-ddb",
                logGroup,
            }),
            environment: {
                NODE_ENV: config.nodeEnv,
                PORT: config.port.toString(),
                HOST: "0.0.0.0",
                LOG_LEVEL: config.logLevel,
                DYNAMODB_MODE: config.dynamoDbMode,
                DYNAMODB_TABLE_NAME: table.tableName,
                AWS_REGION: config.region,
                CORS_ORIGIN: config.corsOrigin,
                CORS_CREDENTIALS: "false",
            },
            healthCheck: {
                command: [
                    "CMD-SHELL",
                    "node -e \"fetch('http://localhost:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))\"",
                ],
                interval: cdk.Duration.seconds(30),
                timeout: cdk.Duration.seconds(5),
                retries: 3,
                startPeriod: cdk.Duration.seconds(60),
            },
        });

        container.addPortMappings({
            containerPort: config.port,
            protocol: ecs.Protocol.TCP,
        });

        const certificate = config.certificateArn
            ? acm.Certificate.fromCertificateArn(this, "Cert", config.certificateArn)
            : undefined;

        const fargateService = new ecsPatterns.ApplicationLoadBalancedFargateService(
            this,
            "FargateService",
            {
                cluster,
                taskDefinition,
                serviceName: `fastify-ddb-${config.environmentName}`,
                desiredCount: config.desiredCount,
                publicLoadBalancer: true,
                listenerPort: certificate ? 443 : 80,
                protocol: certificate
                    ? elbv2.ApplicationProtocol.HTTPS
                    : elbv2.ApplicationProtocol.HTTP,
                certificate,
                redirectHTTP: Boolean(certificate),
                healthCheckGracePeriod: cdk.Duration.seconds(60),
                circuitBreaker: {
                    enable: true,
                    rollback: true,
                },
            }
        );

        // Readiness path so ALB only routes when DynamoDB is reachable
        fargateService.targetGroup.configureHealthCheck({
            path: "/ready",
            interval: cdk.Duration.seconds(30),
            timeout: cdk.Duration.seconds(5),
            healthyThresholdCount: 2,
            unhealthyThresholdCount: 3,
        });

        const scaling = fargateService.service.autoScaleTaskCount({
            minCapacity: config.minCapacity,
            maxCapacity: config.maxCapacity,
        });

        scaling.scaleOnCpuUtilization("CpuScaling", {
            targetUtilizationPercent: 70,
            scaleInCooldown: cdk.Duration.seconds(60),
            scaleOutCooldown: cdk.Duration.seconds(60),
        });

        scaling.scaleOnMemoryUtilization("MemoryScaling", {
            targetUtilizationPercent: 80,
            scaleInCooldown: cdk.Duration.seconds(60),
            scaleOutCooldown: cdk.Duration.seconds(60),
        });

        // CloudWatch alarms
        const cpuAlarm = new cloudwatch.Alarm(this, "HighCpuAlarm", {
            metric: fargateService.service.metricCpuUtilization(),
            threshold: 85,
            evaluationPeriods: 3,
            datapointsToAlarm: 2,
            comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
            alarmDescription: `High CPU for fastify-ddb-${config.environmentName}`,
            treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
        });

        const target5xxAlarm = new cloudwatch.Alarm(this, "Target5xxAlarm", {
            metric: fargateService.targetGroup.metrics.httpCodeTarget(
                elbv2.HttpCodeTarget.TARGET_5XX_COUNT,
                { period: cdk.Duration.minutes(1), statistic: "Sum" }
            ),
            threshold: 10,
            evaluationPeriods: 3,
            datapointsToAlarm: 2,
            comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
            alarmDescription: `Elevated 5xx for fastify-ddb-${config.environmentName}`,
            treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
        });

        if (config.alarmTopicArn) {
            const topic = sns.Topic.fromTopicArn(this, "AlarmTopic", config.alarmTopicArn);
            const action = new cloudwatchActions.SnsAction(topic);
            cpuAlarm.addAlarmAction(action);
            target5xxAlarm.addAlarmAction(action);
        }

        const scheme = certificate ? "https" : "http";

        new cdk.CfnOutput(this, "LoadBalancerDNS", {
            value: fargateService.loadBalancer.loadBalancerDnsName,
            description: "Load Balancer DNS Name",
            exportName: `FastifyDdb-${config.environmentName}-LoadBalancerDNS`,
        });

        new cdk.CfnOutput(this, "ServiceURL", {
            value: `${scheme}://${fargateService.loadBalancer.loadBalancerDnsName}`,
            description: "Service URL",
            exportName: `FastifyDdb-${config.environmentName}-ServiceURL`,
        });

        new cdk.CfnOutput(this, "TableName", {
            value: table.tableName,
            description: "DynamoDB table name",
            exportName: `FastifyDdb-${config.environmentName}-TableName`,
        });

        new cdk.CfnOutput(this, "ClusterName", {
            value: cluster.clusterName,
            description: "ECS Cluster Name",
            exportName: `FastifyDdb-${config.environmentName}-ClusterName`,
        });

        new cdk.CfnOutput(this, "ServiceName", {
            value: fargateService.service.serviceName,
            description: "ECS Service Name",
            exportName: `FastifyDdb-${config.environmentName}-ServiceName`,
        });
    }
}
