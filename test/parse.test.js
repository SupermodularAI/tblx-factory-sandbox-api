import { test } from "node:test";
import assert from "node:assert/strict";
import { FleetDataError, parseTrips, parseVehicles } from "../src/index.js";

const trip = { vehicleId: "V1", startedAt: "2026-10-01T08:00:00Z", endedAt: "2026-10-01T10:00:00Z", distanceKm: 100, fuelLitres: 30, odometerKm: 1000 };
const vehicle = { id: "V1", model: "Actros", lastServiceKm: 0, serviceIntervalKm: 1500 };

test("parses trips from a JSON string", () => {
  assert.deepEqual(parseTrips(JSON.stringify([trip])), [trip]);
});

test("parses an already-parsed value and drops unknown fields", () => {
  assert.deepEqual(parseTrips([{ ...trip, extra: true }]), [trip]);
});

test("rejects invalid JSON and non-arrays", () => {
  assert.throws(() => parseTrips("{"), FleetDataError);
  assert.throws(() => parseTrips({}), /trips: must be an array/);
});

test("names the offending field", () => {
  assert.throws(() => parseTrips([trip, { ...trip, distanceKm: -1 }]), (err) => err instanceof FleetDataError && err.path === "trips[1].distanceKm");
  assert.throws(() => parseTrips([{ ...trip, vehicleId: "" }]), /trips\[0\]\.vehicleId/);
  assert.throws(() => parseTrips([{ ...trip, startedAt: "yesterday" }]), /ISO 8601/);
});

test("rejects a trip that ends before it starts", () => {
  assert.throws(() => parseTrips([{ ...trip, endedAt: "2026-10-01T07:00:00Z" }]), /trips\[0\]\.endedAt: is before startedAt/);
});

test("parses vehicles and requires a positive service interval", () => {
  assert.deepEqual(parseVehicles([vehicle]), [vehicle]);
  assert.throws(() => parseVehicles([{ ...vehicle, serviceIntervalKm: 0 }]), /vehicles\[0\]\.serviceIntervalKm: must be greater than 0/);
});

const isYearError = (i) => (err) => err instanceof FleetDataError && err.path === `vehicles[${i}].registrationYear`;

test("keeps a valid registrationYear, including the 1990 and 2100 bounds", () => {
  assert.deepEqual(parseVehicles([{ ...vehicle, registrationYear: 2019 }]), [{ ...vehicle, registrationYear: 2019 }]);
  assert.deepEqual(parseVehicles([{ ...vehicle, registrationYear: 1990 }, { ...vehicle, registrationYear: 2100 }]).map((v) => v.registrationYear), [1990, 2100]);
});

test("parses a vehicle without registrationYear as before", () => {
  const [parsed] = parseVehicles([vehicle]);
  assert.deepEqual(parsed, vehicle);
  assert.equal(Object.hasOwn(parsed, "registrationYear"), false);
});

test("rejects a registrationYear that is not an integer", () => {
  assert.throws(() => parseVehicles([{ ...vehicle, registrationYear: 2019.5 }]), isYearError(0));
  assert.throws(() => parseVehicles([{ ...vehicle, registrationYear: "2019" }]), isYearError(0));
  assert.throws(() => parseVehicles([{ ...vehicle, registrationYear: null }]), isYearError(0));
});

test("rejects a registrationYear out of range", () => {
  assert.throws(() => parseVehicles([vehicle, { ...vehicle, registrationYear: 1989 }]), isYearError(1));
  assert.throws(() => parseVehicles([{ ...vehicle, registrationYear: 2101 }]), /vehicles\[0\]\.registrationYear: must be an integer between 1990 and 2100/);
});
