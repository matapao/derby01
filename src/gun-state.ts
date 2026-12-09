import type { Car } from './car-types.ts';

export function jamGun(car: Car) {
  car.gun.jam = false;
}
