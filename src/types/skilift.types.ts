/**
 * Type definitions for SkiLifts DynamoDB table.
 * Domain shapes are kept here; request DTOs live in schemas via z.infer.
 */

/**
 * Base attributes for all ski lift records
 */
export interface SkiLiftBase {
  Lift: string;
  Metadata: string;
}

/**
 * Static data for a ski lift (permanent characteristics)
 */
export interface SkiLiftStaticData extends SkiLiftBase {
  Metadata: "Static Data";
  ExperiencedRidersOnly: boolean;
  VerticalFeet: number;
  LiftTime: string;
}

/**
 * Dynamic data for a ski lift (daily operational data)
 */
export interface SkiLiftDynamicData extends SkiLiftBase {
  Metadata: string;
  TotalUniqueLiftRiders: number;
  AverageSnowCoverageInches: number;
  LiftStatus: "Open" | "Closed" | "Pending";
  AvalancheDanger: "Low" | "Moderate" | "Considerable" | "High" | "Extreme";
}

/**
 * Resort-level data (aggregated data for all lifts)
 */
export interface ResortData extends SkiLiftBase {
  Lift: "Resort Data";
  Metadata: string;
  TotalUniqueLiftRiders: number;
  AverageSnowCoverageInches: number;
  AvalancheDanger: "Low" | "Moderate" | "Considerable" | "High" | "Extreme";
  OpenLifts: number[];
}

/**
 * Union type for all possible ski lift records
 */
export type SkiLiftRecord = SkiLiftStaticData | SkiLiftDynamicData | ResortData;

/**
 * GSI query result: full items when index projection is ALL.
 */
export type SkiLiftByRidersRecord = SkiLiftRecord;

/**
 * Response for paginated queries
 */
export interface PaginatedResponse<T> {
  items: T[];
  nextToken?: string;
  /** @deprecated Prefer nextToken; retained for compatibility */
  lastEvaluatedKey?: {
    Lift: string;
    Metadata: string;
    TotalUniqueLiftRiders?: number;
  };
  count: number;
}
