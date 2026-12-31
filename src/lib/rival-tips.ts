/** Set once the opponent's tips have been rubbed off at this gala. */
export const rivalTipsKey = (eventId: string) => `rival-tips:${eventId}`;
/** Fired on window at that moment, so the party's tips can follow. */
export const RIVAL_TIPS_EVENT = "rival-tips-shown";
