import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShowIdentityKey,
  matchesTracker,
  normalizeShowRecord,
} from '../packages/core/src/availabilityEngine.mjs';
import { AVAILABILITY_STATES } from '../packages/core/src/constants.mjs';
import { validateOfficialBookingUrl, validateTrackerInput } from '../packages/core/src/security.mjs';

test('Stable show identity is deterministic and case/whitespace invariant', () => {
  const showA = {
    platform_slug: 'BookMyShow',
    movie_name: 'Kalki 2898 AD: Part 2',
    theatre_name: 'Prasads Multiplex',
    screen_name: 'PCX Screen',
    show_date: '2026-12-20',
    show_time: '19:30',
    language: 'Telugu',
    format: 'IMAX',
  };
  const showB = {
    platform_slug: ' bookmyshow ',
    movie_name: 'kalki  2898 ad: part 2',
    theatre_name: 'Prasads   Multiplex',
    screen_name: 'pcx screen',
    show_date: '2026-12-20',
    show_time: '19:30',
    language: 'telugu',
    format: 'imax',
  };
  const showDifferentTime = { ...showA, show_time: '22:30' };

  assert.equal(buildShowIdentityKey(showA), buildShowIdentityKey(showB));
  assert.notEqual(buildShowIdentityKey(showA), buildShowIdentityKey(showDifferentTime));
});

test('Unknown provider status is normalized to UNKNOWN and NEVER SOLD_OUT', () => {
  const normalized = normalizeShowRecord(
    {
      movie_name: 'Spirit',
      theatre_name: 'AMB Cinemas',
      show_date: '2026-12-25',
      show_time: '18:00',
      language: 'Telugu',
      format: 'IMAX',
      booking_status: 'UNEXPECTED_PAYLOAD_GARBAGE',
    },
    'bookmyshow',
    'BookMyShow'
  );
  assert.equal(normalized.booking_status, AVAILABILITY_STATES.UNKNOWN);
  assert.notEqual(normalized.booking_status, AVAILABILITY_STATES.SOLD_OUT);
});

test('Tracker matcher handles multiple theatres, date range, screen, time slots, language, format, and ticket quantity', () => {
  const tracker = {
    movie_title: 'Kalki 2898 AD: Part 2',
    city_name: 'Hyderabad',
    all_theatres: false,
    theatres: ['Prasads Multiplex', 'AMB Cinemas'],
    screen_preference: 'PCX',
    start_date: '2026-12-20',
    end_date: '2026-12-22',
    time_preference_type: 'slot',
    time_slots: ['evening'],
    preferred_language: 'Telugu',
    preferred_format: 'IMAX',
    ticket_quantity: 4,
    platforms: ['mock', 'bookmyshow'],
  };

  const baseShow = normalizeShowRecord(
    {
      movie_name: 'Kalki 2898 AD: Part 2',
      platform_slug: 'mock',
      city_name: 'Hyderabad',
      theatre_name: 'Prasads Multiplex',
      screen_name: 'PCX Screen',
      show_date: '2026-12-21',
      show_time: '19:30',
      language: 'Telugu',
      format: 'IMAX',
      booking_status: AVAILABILITY_STATES.AVAILABLE,
      seats_available: 10,
    },
    'mock',
    'MockProvider'
  );

  // Exact match
  assert.equal(matchesTracker(baseShow, tracker), true);

  // Second theatre in multi-theatre list matches (with matching screen)
  assert.equal(
    matchesTracker({ ...baseShow, theatre_name: 'AMB Cinemas' }, tracker),
    true
  );

  // Unselected theatre rejected
  assert.equal(
    matchesTracker({ ...baseShow, theatre_name: 'INOX: GVK One' }, tracker),
    false
  );

  // Date outside range rejected
  assert.equal(matchesTracker({ ...baseShow, show_date: '2026-12-23' }, tracker), false);

  // Screen preference mismatch rejected
  assert.equal(matchesTracker({ ...baseShow, screen_name: 'Audi 4' }, tracker), false);

  // Time outside evening slot (morning 09:30) rejected
  assert.equal(matchesTracker({ ...baseShow, show_time: '09:30' }, tracker), false);

  // Language mismatch rejected
  assert.equal(matchesTracker({ ...baseShow, language: 'Hindi' }, tracker), false);

  // Format mismatch rejected
  assert.equal(matchesTracker({ ...baseShow, format: '2D' }, tracker), false);

  // Insufficient seats for requested ticket_quantity (3 < 4) rejected
  assert.equal(matchesTracker({ ...baseShow, seats_available: 3 }, tracker), false);
});

test('Tracker input validation rejects invalid dates, zero tickets, and missing required fields', () => {
  const bad = validateTrackerInput({
    movie_title: '',
    city_name: '',
    platforms: [],
    start_date: '2026-12-25',
    end_date: '2026-12-20',
    ticket_quantity: 0,
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.length >= 4);

  const good = validateTrackerInput({
    movie_title: 'Spirit',
    city_name: 'Hyderabad',
    platforms: ['bookmyshow', 'district'],
    start_date: '2026-12-25',
    end_date: '2026-12-27',
    ticket_quantity: 2,
  });
  assert.equal(good.valid, true);
});

test('Official booking URL validator enforces HTTPS, SSRF protection, and approved domains', () => {
  assert.equal(
    validateOfficialBookingUrl('https://in.bookmyshow.com/buytickets/kalki-hyderabad').valid,
    true
  );
  assert.equal(
    validateOfficialBookingUrl('https://www.district.in/movies/hyderabad').valid,
    true
  );
  // HTTP blocked
  assert.equal(validateOfficialBookingUrl('http://in.bookmyshow.com/test').valid, false);
  // SSRF loopback blocked
  assert.equal(validateOfficialBookingUrl('https://127.0.0.1/admin').valid, false);
  assert.equal(validateOfficialBookingUrl('https://169.254.169.254/latest/meta-data').valid, false);
  // Unapproved external domain blocked
  assert.equal(validateOfficialBookingUrl('https://evil-phishing.example.com/pay').valid, false);
});
