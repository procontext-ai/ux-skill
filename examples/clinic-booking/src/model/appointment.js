// An appointment: one patient, one slot, one treatment
export const STATUSES = ['booked', 'cancelled', 'attended', 'no-show'];

export const appointment = (patient, slot, treatment) => ({ patient, slot, treatment, status: 'booked' });
