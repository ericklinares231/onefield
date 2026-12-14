// How a signed copy was sent: the phone's share sheet, or downloaded + a new email.
// One type for the browser and the server (the database allows exactly these two).
export type SendMethod = "share_sheet" | "email_app";
export const SEND_METHODS: readonly SendMethod[] = ["share_sheet", "email_app"];
export const isSendMethod = (x: unknown): x is SendMethod => SEND_METHODS.includes(x as SendMethod);
