// Patients book a treatment slot online
export function bookPage({ therapists, slots }) {
  return {
    title: 'Book a treatment',
    steps: ['Choose a treatment', 'Choose a therapist or "any"', 'Pick a time', 'Confirm'],
    therapists,
    slots: slots.filter((s) => !s.taken),
  };
}

export function confirmBooking(slot, patient) {
  if (slot.taken) return { error: 'This time was just taken. Please pick another one.' };
  return { appointment: { slot, patient, status: 'booked' }, email: 'confirmation' };
}
