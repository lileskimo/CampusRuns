// Only the deterministic recording assertions depend on this calendar.
export const recordingStart = "2027-01-08T15:30:00+05:30";
export const recordingClock = () => Date.parse(recordingStart);
