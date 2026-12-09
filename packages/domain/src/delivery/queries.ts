import type { Db } from "../db";
import { usersWithApp } from "../notify";
import { saleWeight } from "./trip";

// read model ຂອງແອັບຂົນສົ່ງ — api ເອີ້ນ, web ໃຊ້ type (TripView ...)

const ACTIVE_TRIP = { in: ["PLANNED", "IN_PROGRESS"] as ("PLANNED" | "IN_PROGRESS")[] };

const saleInclude = {
  customer: { select: { name: true, phone: true, address: true } },
  items: {
    select: { qtyBase: true, returnedQty: true, weightActual: true, qty: true, unitName: true, product: { select: { name: true, weightPerUnit: true } } },
  },
} as const;

type SaleWithItems = {
  items: { qty: unknown; qtyBase: unknown; returnedQty: unknown; weightActual: unknown; product: { weightPerUnit: unknown } }[];
};

export function weightOf(sale: SaleWithItems): number {
  return saleWeight(
    sale.items.map((i) => ({
      // ຫັກສ່ວນທີ່ຮັບຄືນ (returnedQty ເປັນຫົວໜ່ວຍທີ່ຂາຍ → ແປງເປັນສັດສ່ວນ)
      qtyBase: Number(i.qty) > 0 ? Number(i.qtyBase) * (1 - Number(i.returnedQty ?? 0) / Number(i.qty)) : 0,
      weightActual: i.weightActual == null ? null : Number(i.weightActual),
      weightPerUnit: i.product.weightPerUnit == null ? null : Number(i.product.weightPerUnit),
    }))
  );
}

/** ບິນທີ່ລໍຖ້າຈັດສົ່ງ ແລະບໍ່ຢູ່ໃນຖ້ຽວທີ່ກຳລັງດຳເນີນ */
export async function getBoard(db: Db) {
  const [sales, vehicles, driverIds] = await Promise.all([
    db.sale.findMany({
      where: {
        status: "COMPLETED",
        deliveryStatus: "PENDING",
        deliveryStops: { none: { status: "PENDING", trip: { status: ACTIVE_TRIP } } },
      },
      include: saleInclude,
      orderBy: [{ deliveryDate: "asc" }, { createdAt: "asc" }],
    }),
    db.vehicle.findMany({ where: { isActive: true }, orderBy: { plate: "asc" } }),
    usersWithApp(db, "delivery", "EDIT"),
  ]);
  const drivers = await db.user.findMany({
    where: { id: { in: driverIds } },
    select: { id: true, name: true, employee: { select: { code: true } } },
    orderBy: { name: "asc" },
  });
  return {
    sales: sales.map((s) => ({
      id: s.id,
      code: s.code,
      customer: s.customer?.name ?? s.customerName ?? "-",
      address: s.shipAddress ?? s.customer?.address ?? "",
      phone: s.shipPhone ?? s.customer?.phone ?? "",
      deliveryDate: s.deliveryDate?.toISOString() ?? null,
      total: Number(s.total),
      itemCount: s.items.length,
      weight: weightOf(s),
    })),
    vehicles: vehicles.map((v) => ({ id: v.id, plate: v.plate, name: v.name, capacityKg: v.capacityKg == null ? null : Number(v.capacityKg) })),
    drivers: drivers.map((d) => ({ id: d.id, name: d.employee ? `${d.name} (${d.employee.code})` : d.name })),
  };
}

const tripInclude = {
  vehicle: { select: { plate: true, name: true } },
  driver: { select: { name: true } },
  stops: {
    orderBy: { seq: "asc" as const },
    include: {
      proofs: { select: { id: true } },
      sale: { include: saleInclude },
    },
  },
} as const;

function shapeTrip(t: Awaited<ReturnType<typeof loadTrips>>[number]) {
  return {
    id: t.id,
    code: t.code,
    date: t.date.toISOString(),
    status: t.status,
    startedAt: t.startedAt?.toISOString() ?? null,
    finishedAt: t.finishedAt?.toISOString() ?? null,
    note: t.note,
    driverId: t.driverId,
    vehicle: `${t.vehicle.plate} · ${t.vehicle.name}`,
    driver: t.driver.name,
    stops: t.stops.map((s) => ({
      id: s.id,
      seq: s.seq,
      status: s.status,
      receiverName: s.receiverName,
      note: s.note,
      doneAt: s.doneAt?.toISOString() ?? null,
      proofIds: s.proofs.map((p) => p.id),
      saleId: s.sale.id,
      saleCode: s.sale.code,
      customer: s.sale.customer?.name ?? s.sale.customerName ?? "-",
      address: s.sale.shipAddress ?? s.sale.customer?.address ?? "",
      phone: s.sale.shipPhone ?? s.sale.customer?.phone ?? "",
      weight: weightOf(s.sale),
      items: s.sale.items.map((i) => ({ name: i.product.name, qty: Number(i.qty), unit: i.unitName })),
    })),
  };
}

function loadTrips(db: Db, where: object, take = 100) {
  return db.deliveryTrip.findMany({ where, include: tripInclude, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take });
}

export type TripView = ReturnType<typeof shapeTrip>;

export async function listTrips(db: Db) {
  return (await loadTrips(db, {})).map(shapeTrip);
}

/** ຖ້ຽວຂອງຄົນຂັບ: ທີ່ກຳລັງດຳເນີນ + 10 ຖ້ຽວລ່າສຸດທີ່ຈົບແລ້ວ */
export async function myTrips(db: Db, userId: string) {
  const [active, done] = await Promise.all([
    loadTrips(db, { driverId: userId, status: ACTIVE_TRIP }),
    loadTrips(db, { driverId: userId, status: "DONE" }, 10),
  ]);
  return { active: active.map(shapeTrip), done: done.map(shapeTrip) };
}

export async function listVehicles(db: Db) {
  const vehicles = await db.vehicle.findMany({
    include: { costs: { orderBy: { date: "desc" }, take: 20, include: { user: { select: { name: true } } } } },
    orderBy: [{ isActive: "desc" }, { plate: "asc" }],
  });
  const totals = await db.vehicleCost.groupBy({ by: ["vehicleId"], _sum: { amount: true } });
  const totalOf = new Map(totals.map((t) => [t.vehicleId, Number(t._sum.amount ?? 0)]));
  return vehicles.map((v) => ({
    id: v.id,
    plate: v.plate,
    name: v.name,
    capacityKg: v.capacityKg == null ? null : Number(v.capacityKg),
    isActive: v.isActive,
    note: v.note,
    costTotal: totalOf.get(v.id) ?? 0,
    costs: v.costs.map((c) => ({
      id: c.id,
      date: c.date.toISOString(),
      type: c.type,
      amount: Number(c.amount),
      method: c.method,
      note: c.note,
      user: c.user.name,
    })),
  }));
}

/** ຈຳນວນຖ້ຽວທີ່ກຳລັງດຳເນີນ (badge ໃນ launcher) */
export function activeTripCount(db: Db) {
  return db.deliveryTrip.count({ where: { status: ACTIVE_TRIP } });
}

export type Board = Awaited<ReturnType<typeof getBoard>>;
export type VehicleView = Awaited<ReturnType<typeof listVehicles>>[number];
