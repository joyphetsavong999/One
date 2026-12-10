import { describe, expect, it } from "vitest";
import { EMPTY_SHIPPING, WALK_IN, cartShortages, restoreCart, toHeldPayload, type CartLine, type PosProduct } from "./pos-cart";

const product = (over: Partial<PosProduct> = {}): PosProduct => ({
  id: "p1",
  sku: "S1",
  barcode: null,
  name: "ເຫຼັກ 12",
  categoryId: "c",
  baseUnitId: "pc",
  baseUnit: { name: "ເສັ້ນ" },
  sellPrice: "100",
  priceWsCash: "90",
  priceWsCredit: null,
  priceProject: null,
  stockQty: "50",
  minStock: "0",
  weightPerUnit: null,
  image: null,
  description: null,
  units: [{ unitId: "bd", factor: "10", sellPrice: "950", barcode: null, unit: { name: "ມັດ" } }],
  ...over,
});

const line = (over: Partial<CartLine> = {}): CartLine => ({
  productId: "p1",
  name: "ເຫຼັກ 12",
  unitId: "bd",
  unitName: "ມັດ",
  unitOptions: [
    { unitId: "pc", name: "ເສັ້ນ", sellPrice: "100" },
    { unitId: "bd", name: "ມັດ", sellPrice: "950" },
  ],
  qty: "2",
  unitPrice: "950",
  extraQty: "3",
  ...over,
});

const state = (cart: CartLine[], customerId = WALK_IN) => ({
  cart,
  customerId,
  customerName: customerId === WALK_IN ? "ລົດກະບະ" : "",
  discount: "50",
  shipping: { ...EMPTY_SHIPPING, shipAddress: "ບ້ານ ໂພນໄຊ" },
  quoteId: undefined,
});

describe("toHeldPayload → restoreCart", () => {
  it("ພັກແລ້ວເອີ້ນຄືນ ໄດ້ກະຕ່າເດີມ (ມັດ + ເສັ້ນເສດ, ສ່ວນຫຼຸດ, ຈັດສົ່ງ, ລູກຄ້າທົ່ວໄປ)", () => {
    const r = restoreCart(toHeldPayload(state([line()])), [product()], []);
    expect(r.cart).toEqual([line()]);
    expect([r.customerId, r.customerName, r.discount, r.shipping.shipAddress]).toEqual([WALK_IN, "ລົດກະບະ", "50", "ບ້ານ ໂພນໄຊ"]);
    expect([r.dropped, r.priceChanged, r.customerMissing]).toEqual([0, 0, false]);
  });

  it("ສິນຄ້າຖືກປິດ ຫຼືຫົວໜ່ວຍບໍ່ມີແລ້ວ → ຕັດອອກ", () => {
    const payload = toHeldPayload(state([line(), line({ productId: "gone" })]));
    const noBundle = product({ units: [] });
    expect(restoreCart(payload, [product()], []).dropped).toBe(1);
    expect(restoreCart(payload, [noBundle], []).cart).toEqual([]);
  });

  it("ລາຄາປ່ຽນ → ຄົງລາຄາຕອນພັກ ແຕ່ໝາຍລາຍການ", () => {
    const r = restoreCart(toHeldPayload(state([line()])), [product({ units: [{ unitId: "bd", factor: "10", sellPrice: "990", barcode: null, unit: { name: "ມັດ" } }] })], []);
    expect(r.priceChanged).toBe(1);
    expect(r.cart[0].unitPrice).toBe("950");
    expect(r.cart[0].priceChanged).toBe(true);
  });

  it("ລູກຄ້າໃນລະບົບ: ໃຊ້ລາຄາຕາມລະດັບ; ລູກຄ້າຫາຍ → ລູກຄ້າທົ່ວໄປ", () => {
    const ws = { id: "c1", name: "ຮ້ານ A", phone: null, address: null, priceTier: "WHOLESALE_CASH" as const };
    const held = toHeldPayload(state([line({ unitId: "pc", unitName: "ເສັ້ນ", unitPrice: "90", extraQty: undefined })], "c1"));
    expect(held.customerName).toBe("");
    const ok = restoreCart(held, [product()], [ws]);
    expect([ok.customerId, ok.priceChanged]).toEqual(["c1", 0]);
    const missing = restoreCart(held, [product()], []);
    expect([missing.customerId, missing.customerMissing, missing.priceChanged]).toEqual([WALK_IN, true, 1]);
  });
});

describe("ລູກຄ້າໂຄງການໃນໜ້າຮ້ານ", () => {
  it("ເອີ້ນບິນຄືນ: ລູກຄ້າໂຄງການ ທຽບກັບລາຄາຂາຍຍ່ອຍ (ໜ້າຮ້ານບໍ່ຂາຍລາຄາໂຄງການ)", () => {
    const proj = { id: "cp", name: "ໂຄງການ", phone: null, address: null, priceTier: "PROJECT" as const };
    const p = product({ priceProject: "60" });
    const r = restoreCart(toHeldPayload(state([line({ unitId: "pc", unitName: "ເສັ້ນ", unitPrice: "100", extraQty: undefined })], "cp")), [p], [proj]);
    expect(r.priceChanged).toBe(0);
    expect(r.cart[0].unitOptions.map((u) => u.sellPrice)).toEqual(["100", "950"]);
  });
});

describe("cartShortages", () => {
  it("sums a bundle line (with loose pieces) and a separate piece line of the same product", () => {
    const p = product({ stockQty: "30" });
    const cart = [line({ qty: "2", extraQty: "5" }), line({ unitId: "pc", unitName: "ເສັ້ນ", qty: "6", unitPrice: "100", extraQty: undefined })];
    const s = cartShortages(cart, [p]);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ productId: "p1", sellable: 30, need: 31, unitName: "ເສັ້ນ" });
    expect(cartShortages([line({ qty: "2", extraQty: "5" })], [p])).toEqual([]);
  });
});
