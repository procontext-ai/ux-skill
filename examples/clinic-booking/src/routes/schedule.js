// Front desk staff see the day's schedule of every therapist
export function daySchedule(day, appointments) {
  return appointments.filter((a) => a.slot.day === day).sort((a, b) => a.slot.start - b.slot.start);
}

export function markNoShow(appointment) {
  return { ...appointment, status: 'no-show' };
}
