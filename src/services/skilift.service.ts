import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { SkiLiftRepository } from "../repositories/skilift.repository.js";
import type {
  CreateDynamicDataInput,
  CreateResortDataInput,
  CreateStaticDataInput,
  LiftQueryInput,
  ListQueryInput,
  QueryByRidersInput,
  UpdateDynamicDataInput,
  UpdateStaticDataInput,
} from "../schemas/skilift.schemas.js";
import type {
  PaginatedResponse,
  ResortData,
  SkiLiftDynamicData,
  SkiLiftRecord,
  SkiLiftStaticData,
} from "../types/skilift.types.js";
import { NotFoundError, ValidationError } from "../utils/error-handler.js";

/**
 * Domain service for SkiLift CRUD operations.
 */
export class SkiLiftService {
  private readonly repo: SkiLiftRepository;

  constructor(dynamodb: DynamoDBDocumentClient, repo?: SkiLiftRepository) {
    this.repo = repo ?? new SkiLiftRepository(dynamodb);
  }

  async createStaticData(data: CreateStaticDataInput): Promise<SkiLiftStaticData> {
    const item: SkiLiftStaticData = {
      Lift: data.Lift,
      Metadata: "Static Data",
      ExperiencedRidersOnly: data.ExperiencedRidersOnly,
      VerticalFeet: data.VerticalFeet,
      LiftTime: data.LiftTime,
    };
    await this.repo.putItem(item, { failIfExists: true });
    return item;
  }

  async createDynamicData(data: CreateDynamicDataInput): Promise<SkiLiftDynamicData> {
    const item: SkiLiftDynamicData = {
      Lift: data.Lift,
      Metadata: data.Metadata,
      TotalUniqueLiftRiders: data.TotalUniqueLiftRiders,
      AverageSnowCoverageInches: data.AverageSnowCoverageInches,
      LiftStatus: data.LiftStatus,
      AvalancheDanger: data.AvalancheDanger,
    };
    await this.repo.putItem(item, { failIfExists: true });
    return item;
  }

  async createResortData(data: CreateResortDataInput): Promise<ResortData> {
    const item: ResortData = {
      Lift: "Resort Data",
      Metadata: data.Metadata,
      TotalUniqueLiftRiders: data.TotalUniqueLiftRiders,
      AverageSnowCoverageInches: data.AverageSnowCoverageInches,
      AvalancheDanger: data.AvalancheDanger,
      OpenLifts: data.OpenLifts,
    };
    await this.repo.putItem(item, { failIfExists: true });
    return item;
  }

  async getSkiLift(lift: string, metadata: string): Promise<SkiLiftRecord> {
    const item = await this.repo.getItem(lift, metadata);
    if (!item) {
      throw new NotFoundError(`Ski lift data not found for ${lift} - ${metadata}`);
    }
    return item;
  }

  async queryLiftData(
    lift: string,
    query: LiftQueryInput | number = 20
  ): Promise<PaginatedResponse<SkiLiftRecord>> {
    if (typeof query === "number") {
      return this.repo.queryByLift(lift, query);
    }
    return this.repo.queryByLift(lift, query.limit ?? 20, query.nextToken);
  }

  async updateStaticData(lift: string, data: UpdateStaticDataInput): Promise<SkiLiftStaticData> {
    this.assertHasUpdates(data);
    return this.repo.updateItem<SkiLiftStaticData>(lift, "Static Data", {
      ExperiencedRidersOnly: data.ExperiencedRidersOnly,
      VerticalFeet: data.VerticalFeet,
      LiftTime: data.LiftTime,
    });
  }

  async updateDynamicData(
    lift: string,
    metadata: string,
    data: UpdateDynamicDataInput
  ): Promise<SkiLiftDynamicData> {
    this.assertHasUpdates(data);
    return this.repo.updateItem<SkiLiftDynamicData>(lift, metadata, {
      TotalUniqueLiftRiders: data.TotalUniqueLiftRiders,
      AverageSnowCoverageInches: data.AverageSnowCoverageInches,
      LiftStatus: data.LiftStatus,
      AvalancheDanger: data.AvalancheDanger,
    });
  }

  async deleteSkiLift(lift: string, metadata: string): Promise<void> {
    await this.repo.deleteItem(lift, metadata);
  }

  async listSkiLifts(query: ListQueryInput): Promise<PaginatedResponse<SkiLiftRecord>> {
    const exclusiveStartKey =
      query.lastEvaluatedLift && query.lastEvaluatedMetadata
        ? {
            Lift: query.lastEvaluatedLift,
            Metadata: query.lastEvaluatedMetadata,
          }
        : undefined;

    return this.repo.scanAll(query.limit ?? 20, query.nextToken, exclusiveStartKey);
  }

  async queryByRiders(
    lift: string,
    query: QueryByRidersInput
  ): Promise<PaginatedResponse<SkiLiftRecord>> {
    if (
      query.minRiders !== undefined &&
      query.maxRiders !== undefined &&
      query.minRiders > query.maxRiders
    ) {
      throw new ValidationError("minRiders cannot be greater than maxRiders");
    }

    return this.repo.queryByRiders(lift, {
      minRiders: query.minRiders,
      maxRiders: query.maxRiders,
      limit: query.limit ?? 20,
      nextToken: query.nextToken,
    });
  }

  async checkReadiness(): Promise<void> {
    await this.repo.ping();
  }

  private assertHasUpdates(data: object): void {
    if (!Object.values(data).some((v) => v !== undefined)) {
      throw new ValidationError("No fields to update");
    }
  }
}
