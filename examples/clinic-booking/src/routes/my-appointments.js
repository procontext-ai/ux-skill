// Patients see their upcoming appointments and cancel them
export function myAppointments(patient, appointments) {
  return appointments.filter((a) => a.patient === patient.id && a.status === 'booked');
}

export function cancel(appointment, now) {
  const hours = (appointment.slot.start - now) / 36e5;
  if (hours < 24) return { error: 'Cancellations less than 24 hours ahead are charged. Please call the clinic.' };
  return { ...appointment, status: 'cancelled' };
}
