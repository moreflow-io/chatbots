/**
 * The data of a Moreflow operation response: `{ success: true, data }` unwraps to `data`,
 * `{ success: false, error }` throws `toError(payload)` unchanged, and any other payload
 * is a direct operation result returned as-is.
 */
export declare function unwrapOperationPayload<T = unknown>(payload: unknown, toError: (payload: unknown) => Error): T;
/** The record without `undefined`, `null` and `''` fields, so optional inputs are omitted rather than sent blank. */
export declare function compactRecord(record: Record<string, unknown>): Record<string, unknown>;
