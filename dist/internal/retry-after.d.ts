/**
 * Seconds from a `Retry-After` header: delta seconds (`120`) or an HTTP date.
 * A blank, malformed or negative value is `undefined`; a date in the past is `0`.
 */
export declare function parseRetryAfterSeconds(header: string | null | undefined, now?: number): number | undefined;
