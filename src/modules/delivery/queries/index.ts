import "server-only";
import { apiGet } from "@/core/api-client";
import type { Board, TripView, VehicleView } from "@one/domain/delivery/queries";

// ອ່ານຂໍ້ມູນແອັບຂົນສົ່ງຈາກ api (NestJS) — logic ຢູ່ packages/domain/src/delivery/queries.ts
export type { Board, TripView, VehicleView };

export const getBoard = () => apiGet<Board>("/delivery/board");
export const listTrips = () => apiGet<TripView[]>("/delivery/trips");
/** ຖ້ຽວຂອງຜູ້ໃຊ້ທີ່ login (api ໃຊ້ session — ບໍ່ຮັບ userId ຈາກຂ້າງນອກ) */
export const myTrips = () => apiGet<{ active: TripView[]; done: TripView[] }>("/delivery/my-trips");
export const listVehicles = () => apiGet<VehicleView[]>("/delivery/vehicles");
export const activeTripCount = async () => (await apiGet<{ count: number }>("/delivery/active-count")).count;
