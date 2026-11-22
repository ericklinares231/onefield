const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True for a well-formed id (as used in web addresses like /jobs/<id>). */
export function isUuid(value: string): boolean {
  return UUID.test(value);
}
