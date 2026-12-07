/** A version's unique id: company|measurement|key. Shared by the seed and the write services. */
export const uidOf = (companyId: string, measurement: string, key: string) => `${companyId}|${measurement}|${key}`;
