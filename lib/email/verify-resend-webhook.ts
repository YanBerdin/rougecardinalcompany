import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const SECRET_PREFIX = "whsec_";
const SIGNATURE_VERSION = "v1";
const TIMESTAMP_TOLERANCE_SECONDS = 5 * 60;

export interface SvixHeaders {
    id: string | null;
    timestamp: string | null;
    signature: string | null;
}

function isTimestampFresh(timestamp: string): boolean {
    const timestampSeconds = Number(timestamp);
    if (!Number.isInteger(timestampSeconds)) return false;
    const nowSeconds = Math.floor(Date.now() / 1000);
    return Math.abs(nowSeconds - timestampSeconds) <= TIMESTAMP_TOLERANCE_SECONDS;
}

function computeSignature(secret: string, signedContent: string): Buffer {
    const secretBytes = Buffer.from(secret.replace(SECRET_PREFIX, ""), "base64");
    return createHmac("sha256", secretBytes).update(signedContent).digest();
}

function matchesAnySignature(signatureHeader: string, expected: Buffer): boolean {
    return signatureHeader.split(" ").some((entry) => {
        const [version, encodedSignature] = entry.split(",");
        if (version !== SIGNATURE_VERSION || !encodedSignature) return false;
        const candidate = Buffer.from(encodedSignature, "base64");
        return candidate.length === expected.length && timingSafeEqual(candidate, expected);
    });
}

/**
 * Verifies a Resend (Svix) webhook signature against the raw request body.
 * @see https://docs.svix.com/receiving/verifying-payloads/how-manual
 */
export function verifyResendWebhook(
    rawBody: string,
    headers: SvixHeaders,
    secret: string
): boolean {
    const { id, timestamp, signature } = headers;
    if (!id || !timestamp || !signature) return false;
    if (!isTimestampFresh(timestamp)) return false;

    const expected = computeSignature(secret, `${id}.${timestamp}.${rawBody}`);
    return matchesAnySignature(signature, expected);
}
