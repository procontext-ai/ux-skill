# UX Inventory

Last scan: 2026-12-14

## Overview

Online booking for a small physiotherapy clinic. Patients book, see and cancel their treatments without calling; the front desk runs the day's schedule for four therapists. The promise to patients: a treatment at a time that fits their week, in a minute. The design stays plain and calm - many patients are older or in pain, and use their phone.
- source: docs/front-desk-notes.md

## User Profiles

- **UP-1 Patient** - books, attends and cancels treatments online · explicit · src/routes/book.js:1
  - performs: TK-1, TK-2, TK-3
  - goals: GL-1
- **UP-2 Front desk staff** - runs the day's schedule and handles calls · explicit · src/routes/schedule.js:1
  - performs: TK-4, TK-5
- **UP-3 Therapist** - treats patients and follows their own schedule · implicit · docs/front-desk-notes.md:7
  - performs: TK-4

## Journeys

- **JR-1 From first booking to attended treatment** - book online, get a confirmation, see it under my appointments, attend · implicit · src/routes/book.js:13
  - tasks: TK-1, TK-2
  - by: UP-1

## Tasks

- **TK-1 Book a treatment** - choose treatment, therapist and time, then confirm · explicit · src/routes/book.js:2
  - by: UP-1
  - uses: TO-1, TO-2
- **TK-2 See my upcoming appointments** - list of booked appointments · explicit · src/routes/my-appointments.js:2
  - by: UP-1
  - uses: TO-1
- **TK-3 Cancel an appointment** - free the slot at least 24 hours ahead · explicit · src/routes/my-appointments.js:6
  - by: UP-1
  - uses: TO-1
- **TK-4 Check the day's schedule** - every therapist's appointments of one day · explicit · src/routes/schedule.js:2
  - by: UP-2, UP-3
  - uses: TO-1
- **TK-5 Record a no-show** - mark a patient who didn't come · explicit · src/routes/schedule.js:6
  - by: UP-2
  - uses: TO-1
- **TK-6 Move an appointment** - choose another time for a booked treatment · implicit · docs/front-desk-notes.md:3
  - by: UP-1, UP-2
  - uses: TO-1, TO-2

## Task Objects

- **TO-1 Appointment** - one patient, one slot, one treatment · explicit · src/model/appointment.js:1
  - states: booked, cancelled, attended, no-show (src/model/appointment.js:2)
- **TO-2 Slot** - a bookable time of one therapist · explicit · src/model/slot.js:1

## Goals

- **GL-1 Get treated at a time that fits my week** - without calling the clinic · implicit · src/routes/book.js:5
  - for: UP-1

## UX Objectives

- **UO-1 A returning patient books a treatment in under a minute** - proposed · implicit · src/routes/book.js:5

## Pain Points

- **PP-1 Moving an appointment means cancelling and booking again** - patients often lose their slot · explicit · docs/front-desk-notes.md:5
  - affects: TK-6, TK-3, UP-1
- **PP-2 Monday mornings are flooded with calls to move appointments** - front desk can't keep up · explicit · docs/front-desk-notes.md:3
  - affects: UP-2, TK-6
- **PP-3 Late cancellation is only possible by phone** - the screen tells patients to call · explicit · src/routes/my-appointments.js:8
  - affects: TK-3, UP-1, UP-2

## Context of Use

### Environments

- **CU-1 Shared screen in the treatment room** - therapists print the schedule instead · explicit · docs/front-desk-notes.md:7
  - affects: UP-3, TK-4

### Devices & Tools

### Constraints

- **CU-2 24-hour cancellation rule** - later cancellations are charged · explicit · src/routes/my-appointments.js:8

## Open Questions

- **OQ-1** Do therapists need their own view of the schedule, or is the front desk's view enough? · re: UP-3, TK-4

## Research Log

## Clinic world

- **treatment-series** - most prescriptions cover six treatments, booked as a series with the same therapist; moving one of them must keep the rest of the series (see TK-6)
- **phone-first-patients** - many older patients still call rather than book online; the front desk books for them
- **therapist-day** - a therapist's day has fixed 30-minute treatments, with a break at noon
