// A bookable time of one therapist
export const slot = (therapist, day, start, minutes = 30) => ({ therapist, day, start, minutes, taken: false });
