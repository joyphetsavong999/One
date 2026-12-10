// E2E: เรียก server actions ผ่าน HTTP แบบเดียวกับเบราว์เซอร์ แล้วตรวจผลใน DB จริง
// รัน: npm run build && npm start (web :3000 + api :4000) แล้ว npx tsx scripts/e2e.ts
//      (web พอร์ตอื่น: E2E_BASE=http://localhost:3124 npx tsx scripts/e2e.ts)
// สร้าง/ลบข้อมูลทดสอบเองทั้งหมด (ปลอดภัยกับข้อมูลจริง)
import "dotenv/config";
import { readFileSync } from "fs";
import { PrismaClient, Prisma } from "../packages/domain/src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const BASE = process.env.E2E_BASE ?? "http://localhost:3000";
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

// ── action id จาก build manifest ──
type Manifest = {
  node: Record<
    string,
    { workers: Record<string, { exportedName: string; filename: string }> }
  >;
};
const manifest: Manifest = JSON.parse(
  readFileSync("./.next/server/server-reference-manifest.json", "utf8")
);
function findAction(name: string): { id: string; path: string } {
  for (const [id, entry] of Object.entries(manifest.node)) {
    const workers = Object.entries(entry.workers);
    const hit = workers.find(([, w]) => w.exportedName === name);
    if (hit) {
      const route = hit[0]
        .replace(/^app/, "")
        .replace(/\/page$/, "")
        .replace(/\([^)]+\)\//g, "");
      return { id, path: route || "/" };
    }
  }
  throw new Error(`action not found: ${name}`);
}

// ── login + cookie ──
let cookie = "";
function mergeCookies(res: Response) {
  const set = res.headers.getSetCookie?.() ?? [];
  for (const c of set) {
    const pair = c.split(";")[0];
    const name = pair.split("=")[0];
    cookie = cookie
      .split("; ")
      .filter((x) => x && !x.startsWith(name + "="))
      .concat(pair)
      .join("; ");
  }
}
async function login() {
  const r1 = await fetch(`${BASE}/api/auth/csrf`);
  mergeCookies(r1);
  const { csrfToken } = await r1.json();
  const r2 = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: "POST",
    redirect: "manual",
    headers: { "Content-Type": "application/x-www-form-urlencoded", cookie },
    body: new URLSearchParams({ csrfToken, username: "admin", password: "admin123" }),
  });
  mergeCookies(r2);
}

async function callAction(name: string, arg: unknown): Promise<string> {
  const { id, path } = findAction(name);
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: {
      "Next-Action": id,
      "Content-Type": "text/plain;charset=UTF-8",
      cookie,
    },
    body: JSON.stringify([arg]),
  });
  return await res.text();
}

/** server action ທີ່ຮັບ FormData (ຄືກັບ React encodeReply: field "_1_<key>" + root "0" = ["$K1"]) */
async function callActionForm(name: string, fields: Record<string, string | Blob>): Promise<string> {
  const { id, path } = findAction(name);
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(`_1_${k}`, v);
  fd.append("0", JSON.stringify(["$K1"]));
  const res = await fetch(`${BASE}${path}`, { method: "POST", headers: { "Next-Action": id, cookie }, body: fd });
  return await res.text();
}

// ── assertions ──
let passed = 0;
let failed = 0;
function check(label: string, cond: boolean, detail = "") {
  if (cond) {
    passed++;
    console.log(`  ✓ ${label}`);
  } else {
    failed++;
    console.log(`  ✗ ${label} ${detail}`);
  }
}
const near = (a: number, b: number, eps = 0.01) => Math.abs(a - b) < eps;

/**
 * ລ້າງຂໍ້ມູນທົດສອບ — ຊອກຈາກເຄື່ອງໝາຍ E2E (SKU E2E-PROD, ລູກຄ້າ/ຜູ້ສະໜອງ E2E, ລົດ E2E-1 …)
 * ແລະ t0 = ເວລາສ້າງສິນຄ້າທົດສອບ. ແລ່ນທຸກເທື່ອ ເຖິງວ່າ e2e ລົ້ມກາງທາງ; ແລ່ນດ່ຽວໄດ້: npx tsx scripts/e2e.ts --cleanup
 */
async function cleanup() {
  const product = await prisma.product.findFirst({ where: { sku: "E2E-PROD" } });
  const t0 = product?.createdAt ?? new Date();
  const customer = await prisma.customer.findFirst({ where: { name: "E2E ລູກຄ້າ" } });
  const supplier = await prisma.supplier.findFirst({ where: { name: "E2E ຜູ້ສະໜອງ" } });
  const admin = await prisma.user.findUniqueOrThrow({ where: { username: "admin" } });
  // ກະທີ່ e2e ເປີດເອງ (admin, ເປີດຫຼັງສ້າງສິນຄ້າທົດສອບ)
  const e2eShifts = product
    ? await prisma.cashShift.findMany({ where: { userId: admin.id, openingCash: 100000, openedAt: { gte: t0 } }, select: { id: true } })
    : [];
  const productIds = product ? [product.id] : [];
  const customerIds = customer ? [customer.id] : [];
  const supplierIds = supplier ? [supplier.id] : [];
  const saleIds = (
    await prisma.sale.findMany({
      where: { OR: [{ items: { some: { productId: { in: productIds } } } }, { customerId: { in: customerIds } }] },
      select: { id: true },
    })
  ).map((x) => x.id);
  await prisma.auditLog.deleteMany({ where: { refId: { in: [...saleIds, ...productIds, ...e2eShifts.map((x) => x.id)] } } });
  const e2eTrips = await prisma.deliveryTrip.findMany({ where: { vehicle: { plate: "E2E-1" } }, select: { id: true, code: true } });
  await prisma.notification.deleteMany({ where: { OR: [{ title: { in: e2eTrips.map((x) => x.code) } }, { type: "stop.failed", createdAt: { gte: t0 } }] } });
  await prisma.auditLog.deleteMany({ where: { refId: { in: e2eTrips.map((x) => x.id) } } });
  // ເກັບ id ຄ່າລົດກ່ອນລຶບ (ໃຊ້ຫາລາຍການບັນຊີຂອງມັນ) — ຄ່າລົດອ້າງເຖິງຖ້ຽວ ຈຶ່ງລຶບກ່ອນລຶບຖ້ຽວ
  const e2eCosts = await prisma.vehicleCost.findMany({ where: { vehicle: { plate: "E2E-1" } }, select: { id: true } });
  await prisma.vehicleCost.deleteMany({ where: { vehicle: { plate: "E2E-1" } } });
  await prisma.deliveryTrip.deleteMany({ where: { id: { in: e2eTrips.map((x) => x.id) } } });
  const e2eVehicle = await prisma.vehicle.findUnique({ where: { plate: "E2E-1" } });
  if (e2eVehicle) {
    await prisma.auditLog.deleteMany({ where: { refId: e2eVehicle.id } });
    await prisma.vehicle.delete({ where: { id: e2eVehicle.id } });
  }
  await prisma.payment.deleteMany({ where: { saleId: { in: saleIds } } });
  const soIds = (await prisma.salesOrder.findMany({ where: { customerId: { in: customerIds } }, select: { id: true } })).map((x) => x.id);
  await prisma.auditLog.deleteMany({ where: { refId: { in: soIds } } });
  await prisma.salesOrder.deleteMany({ where: { id: { in: soIds } } });
  await prisma.quotation.deleteMany({ where: { OR: [{ customerName: "E2E ໂຄງການ" }, { customerId: { in: customerIds } }] } });
  await prisma.sale.deleteMany({ where: { id: { in: saleIds } } });
  await prisma.cashShift.deleteMany({ where: { id: { in: e2eShifts.map((x) => x.id) } } });
  await prisma.stockMovement.deleteMany({ where: { productId: { in: productIds } } });
  await prisma.supplierPrice.deleteMany({ where: { productId: { in: productIds } } });
  const e2ePos = await prisma.purchase.findMany({ where: { supplierId: { in: supplierIds } }, select: { id: true, code: true } });
  await prisma.notification.deleteMany({ where: { title: { in: e2ePos.map((x) => x.code) } } });
  const e2ePrs = await prisma.purchaseRequest.findMany({ where: { note: "E2E PR" }, select: { id: true, code: true } });
  await prisma.notification.deleteMany({ where: { title: { in: e2ePrs.map((x) => x.code) } } });
  await prisma.auditLog.deleteMany({ where: { refId: { in: e2ePrs.map((x) => x.id) } } });
  await prisma.auditLog.deleteMany({ where: { refType: "purchase", refId: { in: e2ePos.map((x) => x.id) } } });
  await prisma.purchaseItem.deleteMany({ where: { OR: [{ productId: { in: productIds } }, { purchaseId: { in: e2ePos.map((x) => x.id) } }] } });
  await prisma.supplierPayment.deleteMany({ where: { purchaseId: { in: e2ePos.map((x) => x.id) } } });
  await prisma.purchase.deleteMany({ where: { id: { in: e2ePos.map((x) => x.id) } } });
  await prisma.purchaseRequest.deleteMany({ where: { id: { in: e2ePrs.map((x) => x.id) } } });
  const e2eCounts = await prisma.stockCount.findMany({ where: { note: "E2E COUNT" }, select: { id: true } });
  await prisma.auditLog.deleteMany({ where: { refId: { in: e2eCounts.map((x) => x.id) } } });
  await prisma.stockCount.deleteMany({ where: { id: { in: e2eCounts.map((x) => x.id) } } });
  // ລາຍການບັນຊີ: ລຶບສະເພາະທີ່ອ້າງເຖິງເອກະສານ E2E (ຫ້າມລຶບຕາມຊ່ວງເວລາ — ອາດລຶບຂອງຜູ້ໃຊ້ທີ່ຂາຍພ້ອມກັນ)
  const e2ePayments = await prisma.supplierPayment.findMany({ where: { supplierId: { in: supplierIds } }, select: { id: true } });
  const e2eExpenses = await prisma.expense.findMany({ where: { note: "E2E EXP" }, select: { id: true } });
  const e2eRuns = await prisma.payrollRun.findMany({ where: { year: 2027, month: 2, createdAt: { gte: t0 } }, select: { id: true } });
  // ຄ່າໃຊ້ຈ່າຍທົດສອບຖືກລຶບໃນ test ເອງ (ບໍ່ມີແຖວເຫຼືອ) → ຫາຈາກຂໍ້ຄວາມໃນ memo ຂອງລາຍການບັນຊີ
  const e2eExpenseEntries = await prisma.journalEntry.findMany({ where: { refType: "expense", memo: { contains: "E2E EXP" } }, select: { refId: true } });
  const journalRefIds = [
    ...e2eExpenseEntries.map((x) => x.refId!).filter(Boolean),
    ...saleIds,
    ...e2ePos.map((x) => x.id),
    ...productIds,
    ...e2ePayments.map((x) => x.id),
    ...e2eExpenses.map((x) => x.id),
    ...e2eRuns.map((x) => x.id),
    ...e2eCosts.map((x) => x.id),
  ];
  if (journalRefIds.length > 0) {
    await prisma.journalEntry.deleteMany({ where: { refId: { in: journalRefIds }, reversalOfId: { not: null } } });
    await prisma.journalEntry.deleteMany({ where: { refId: { in: journalRefIds } } });
  }
  await prisma.supplierPayment.deleteMany({ where: { supplierId: { in: supplierIds } } });
  await prisma.expense.deleteMany({ where: { note: "E2E EXP" } });
  await prisma.auditLog.deleteMany({ where: { action: { in: ["supplierPayment.create", "expense.delete", "expense.create"] }, createdAt: { gte: t0 } } });
  if (product) await prisma.product.delete({ where: { id: product.id } });
  await prisma.payrollRun.deleteMany({ where: { year: 2027, month: 2, createdAt: { gte: t0 } } });
  await prisma.leaveRequest.deleteMany({ where: { reason: { in: ["E2E LEAVE", "E2E UNPAID"] } } });
  await prisma.notification.deleteMany({ where: { type: { in: ["leave.request", "leave.decided"] }, createdAt: { gte: t0 } } });
  await prisma.auditLog.deleteMany({ where: { action: { startsWith: "hr." }, createdAt: { gte: t0 } } });
  const e2eEmp = await prisma.employee.findFirst({ where: { name: "E2E ພະນັກງານ" } });
  if (e2eEmp) {
    await prisma.user.deleteMany({ where: { employeeId: e2eEmp.id } });
    await prisma.employee.delete({ where: { id: e2eEmp.id } });
  }
  await prisma.department.deleteMany({ where: { name: "E2E ພະແນກ" } });
  // ລົງເວລາຂອງ admin ທີ່ e2e ສ້າງ (ລົງເວລາຫຼັງເລີ່ມ e2e)
  if (admin.employeeId && product) await prisma.attendance.deleteMany({ where: { employeeId: admin.employeeId, checkIn: { gte: t0 } } });
  if (customer) await prisma.customer.delete({ where: { id: customer.id } });
  if (supplier) await prisma.supplier.delete({ where: { id: supplier.id } });
  console.log("cleanup done");
}

async function main() {
  await login();
  console.log("login ok");
  const t0 = new Date();

  // ── เตรียมข้อมูลทดสอบ ──
  const cat = await prisma.category.findFirstOrThrow();
  const unit = await prisma.unit.upsert({
    where: { name: "ເສັ້ນ" }, update: {}, create: { name: "ເສັ້ນ" },
  });
  const product = await prisma.product.create({
    data: {
      sku: "E2E-PROD", name: "E2E ສິນຄ້າທົດສອບ", categoryId: cat.id,
      baseUnitId: unit.id, sellPrice: new Prisma.Decimal(10000),
      costPrice: new Prisma.Decimal(6000), weightPerUnit: new Prisma.Decimal(5),
    },
  });
  const customer = await prisma.customer.create({
    data: { name: "E2E ລູກຄ້າ", creditLimit: new Prisma.Decimal(500000) },
  });
  const supplier = await prisma.supplier.create({ data: { name: "E2E ຜູ້ສະໜອງ" } });

  // ── 1. ปรับสต็อกเป็น 100 ──
  console.log("\n1. adjustStock → 100");
  await callAction("adjustStock", { productId: product.id, actualQty: 100 });
  let p = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
  check("stockQty = 100", near(Number(p.stockQty), 100), `got ${p.stockQty}`);
  const adj = await prisma.stockMovement.findFirst({
    where: { productId: product.id, type: "ADJUST" },
  });
  check("movement ADJUST balance 100", !!adj && near(Number(adj.balance), 100));

  // ── 2. PO 50 @8,000 → ต้องอนุมัติ → รับเข้า 2 งวด (20 + 30) → ต้นทุนเฉลี่ยใหม่ ──
  console.log("\n2. createPurchase → approve → receive 20 + 30");
  await callAction("createPurchase", {
    supplierId: supplier.id,
    items: [{ productId: product.id, unitId: unit.id, qty: 50, unitCost: 8000 }],
  });
  const po = await prisma.purchase.findFirstOrThrow({ where: { supplierId: supplier.id }, include: { items: true } });
  check("PO สร้างเป็น PENDING_APPROVAL", po.status === "PENDING_APPROVAL");
  const early = await callAction("receivePurchase", { purchaseId: po.id, lines: [{ itemId: po.items[0].id, qty: 50 }] });
  check("รับของก่อนอนุมัติไม่ได้", early.includes("ຍັງບໍ່ໄດ້ອະນຸມັດ"));
  await callAction("approvePurchase", po.id);
  await callAction("receivePurchase", { purchaseId: po.id, lines: [{ itemId: po.items[0].id, qty: 20 }] });
  let po2 = await prisma.purchase.findUniqueOrThrow({ where: { id: po.id } });
  check("รับ 20/50 → PARTIAL", po2.status === "PARTIAL", `got ${po2.status}`);
  const over = await callAction("receivePurchase", { purchaseId: po.id, lines: [{ itemId: po.items[0].id, qty: 31 }] });
  check("รับเกินที่เหลือไม่ได้ (31 > 30)", over.includes("ເກີນ"));
  await callAction("receivePurchase", { purchaseId: po.id, lines: [{ itemId: po.items[0].id, qty: 30 }] });
  po2 = await prisma.purchase.findUniqueOrThrow({ where: { id: po.id } });
  check("รับครบ → RECEIVED", po2.status === "RECEIVED" && !!po2.receivedAt);
  p = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
  check("stockQty = 150", near(Number(p.stockQty), 150), `got ${p.stockQty}`);
  // 2 งวด: (100×6000 + 20×8000)/120 = 6333.33 → (120×6333.33 + 30×8000)/150 = 6666.67
  check("costPrice เฉลี่ย = 6666.67", near(Number(p.costPrice), 6666.67, 0.02), `got ${p.costPrice}`);
  const prices = await prisma.supplierPrice.count({ where: { supplierId: supplier.id, productId: product.id } });
  check("บันทึกราคาผู้สะหนอง 2 ครั้ง", prices === 2, `got ${prices}`);

  // ── 2c. ใบขอซื้อ → สร้าง PO (รออนุมัติ) ──
  console.log("\n2c. purchase request → PO");
  await callAction("createPurchaseRequest", { note: "E2E PR", items: [{ productId: product.id, qtyBase: 40 }] });
  const pr = await prisma.purchaseRequest.findFirstOrThrow({ where: { note: "E2E PR" } });
  await callAction("createPurchaseFromRequest", {
    requestId: pr.id, supplierId: supplier.id, items: [{ productId: product.id, qty: 40, unitCost: 7500 }],
  });
  const pr2 = await prisma.purchaseRequest.findUniqueOrThrow({ where: { id: pr.id }, include: { purchases: true } });
  check("PR → ORDERED + PO รออนุมัติ", pr2.status === "ORDERED" && pr2.purchases[0]?.status === "PENDING_APPROVAL");
  await callAction("cancelPurchase", pr2.purchases[0].id);

  // ── 2b. กะเงินสด: ขายโดยไม่มีกะต้องถูกปฏิเสธ แล้วเปิดกะ ──
  console.log("\n2b. cash shift (ต้องเปิดกะก่อนขาย)");
  const admin = await prisma.user.findUniqueOrThrow({ where: { username: "admin" } });
  let shift = await prisma.cashShift.findFirst({ where: { userId: admin.id, status: "OPEN" } });
  const e2eOpenedShift = !shift;
  if (!shift) {
    const noShift = await callAction("createSale", {
      customerId: null, discount: 0,
      items: [{ productId: product.id, unitId: unit.id, qty: 1, unitPrice: 10000 }],
      payments: [{ method: "CASH", currency: "LAK", amountReceived: 10000 }],
    });
    check("ขายไม่ได้ถ้ายังไม่เปิดกะ", noShift.includes("ກະລຸນາເປີດກະກ່ອນຂາຍ"));
    await callAction("openShift", { openingCash: 100000 });
    shift = await prisma.cashShift.findFirst({ where: { userId: admin.id, status: "OPEN" } });
    check("เปิดกะ opening 100,000", !!shift && near(Number(shift.openingCash), 100000));
  }

  // ── 3. ขายจ่ายผสม: สด 60,000 + โอน 40,000 ──
  console.log("\n3. createSale จ่ายผสม สด+โอน 10 เส้น");
  await callAction("createSale", {
    customerId: null, discount: 0,
    items: [{ productId: product.id, unitId: unit.id, qty: 10, unitPrice: 10000 }],
    payments: [
      { method: "CASH", currency: "LAK", amountReceived: 60000 },
      { method: "TRANSFER", currency: "LAK", amountReceived: 40000 },
    ],
  });
  p = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
  check("stockQty = 140", near(Number(p.stockQty), 140), `got ${p.stockQty}`);
  const sale1 = await prisma.sale.findFirstOrThrow({
    where: { items: { some: { productId: product.id } } },
    orderBy: { createdAt: "desc" }, include: { payments: true, items: true },
  });
  check("sale PAID total 100,000", sale1.paymentStatus === "PAID" && near(Number(sale1.total), 100000));
  const cashPay = sale1.payments.find((x) => x.method === "CASH");
  const transferPay = sale1.payments.find((x) => x.method === "TRANSFER");
  check(
    "จ่ายผสม 2 รายการ: CASH 60,000 + TRANSFER 40,000",
    sale1.payments.length === 2 &&
      near(Number(cashPay?.amount ?? 0), 60000) &&
      near(Number(transferPay?.amount ?? 0), 40000)
  );
  check("costBase snapshot 6666.67", near(Number(sale1.items[0].costBase), 6666.67, 0.02));

  check("บิลผูกกับกะ + ช่องทาง RETAIL", sale1.shiftId === shift!.id && sale1.channel === "RETAIL");

  // ── 4. ขายเชื่อเกินวงเงิน → ต้องถูกปฏิเสธ ──
  console.log("\n4. createSale CREDIT 600,000 > วงเงิน 500,000");
  const overRes = await callAction("createSale", {
    customerId: customer.id, discount: 0,
    items: [{ productId: product.id, unitId: unit.id, qty: 60, unitPrice: 10000 }],
    payments: [], // ບໍ່ຮັບເງິນ = ຕິດໜີ້ເຕັມຈຳນວນ
  });
  check("ถูกปฏิเสธ (เกินวงเงิน)", overRes.includes("ເກີນວົງເງິນ"));
  p = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
  check("stock ไม่เปลี่ยน (140)", near(Number(p.stockQty), 140), `got ${p.stockQty}`);

  // ── 5. ขายเชื่อในวงเงิน 20 เส้น = 200,000 ──
  console.log("\n5. createSale CREDIT 200,000");
  await callAction("createSale", {
    customerId: customer.id, discount: 0,
    items: [{ productId: product.id, unitId: unit.id, qty: 20, unitPrice: 10000 }],
    payments: [], // ບໍ່ຮັບເງິນ = ຕິດໜີ້ເຕັມຈຳນວນ
  });
  const sale2 = await prisma.sale.findFirstOrThrow({
    where: { customerId: customer.id }, orderBy: { createdAt: "desc" },
  });
  check("sale UNPAID 200,000", sale2.paymentStatus === "UNPAID" && near(Number(sale2.total), 200000));

  // ── 6. รับชำระ 150,000 LAK → PARTIAL แล้วปิดด้วย THB ──
  console.log("\n6. receivePayment 150,000 LAK + THB ปิดยอด");
  await callAction("receivePayment", {
    saleId: sale2.id, method: "CASH", currency: "LAK", amountReceived: 150000,
  });
  let s2 = await prisma.sale.findUniqueOrThrow({ where: { id: sale2.id } });
  check("PARTIAL paid 150,000", s2.paymentStatus === "PARTIAL" && near(Number(s2.paidAmount), 150000));
  // เหลือ 50,000 — จ่าย 100 THB (เรดจาก settings เช่น 640 → 64,000) ต้องตัดแค่ 50,000
  const rateRow = await prisma.setting.findUnique({ where: { key: "rate_THB" } });
  const rate = Number(rateRow?.value ?? 0);
  await callAction("receivePayment", {
    saleId: sale2.id, method: "CASH", currency: "THB", amountReceived: 100,
  });
  s2 = await prisma.sale.findUniqueOrThrow({
    where: { id: sale2.id }, include: { payments: true },
  }) as typeof s2 & { payments: { amount: unknown; currency: string; exchangeRate: unknown }[] };
  check("PAID เต็มจำนวน", s2.paymentStatus === "PAID" && near(Number(s2.paidAmount), 200000));
  const thbPay = await prisma.payment.findFirst({
    where: { saleId: sale2.id, currency: "THB" },
  });
  check(
    `THB payment ตัดหนี้ 50,000 (เรด ${rate})`,
    !!thbPay && near(Number(thbPay.amount), 50000) && near(Number(thbPay.exchangeRate), rate)
  );

  // ── 7. รับคืน 4 จาก 10 เส้นของบิลแรก ──
  console.log("\n7. returnSaleItems 4/10");
  await callAction("returnSaleItems", {
    saleId: sale1.id,
    reason: "CHANGE_MIND",
    items: [{ saleItemId: sale1.items[0].id, qty: 4 }],
  });
  p = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
  check("stock คืนเป็น 124", near(Number(p.stockQty), 124), `got ${p.stockQty}`);
  const s1 = await prisma.sale.findUniqueOrThrow({
    where: { id: sale1.id }, include: { payments: true, items: true },
  });
  check("ยอดบิลลดเหลือ 60,000", near(Number(s1.total), 60000), `got ${s1.total}`);
  check("returnedQty = 4", near(Number(s1.items[0].returnedQty), 4));
  const refund = s1.payments.find((x) => Number(x.amount) < 0);
  check("payment เงินคืน -40,000", !!refund && near(Number(refund.amount), -40000));

  // ── 8. ใบเสนอราคา → แปลงเป็นบิล ──
  console.log("\n8. createQuotation → createSale(quoteId)");
  await callAction("createQuotation", {
    customerId: null, customerName: "E2E ໂຄງການ", discount: 0,
    items: [{ productId: product.id, unitId: unit.id, qty: 5, unitPrice: 10000 }],
  });
  const quote = await prisma.quotation.findFirstOrThrow({
    where: { customerName: "E2E ໂຄງການ" },
  });
  check("quote OPEN 50,000", quote.status === "OPEN" && near(Number(quote.total), 50000));
  await callAction("createSale", {
    customerId: null, customerName: "E2E ໂຄງການ", quoteId: quote.id, discount: 0,
    items: [{ productId: product.id, unitId: unit.id, qty: 5, unitPrice: 10000 }],
    payments: [{ method: "CASH", currency: "LAK", amountReceived: 50000 }],
  });
  const quote2 = await prisma.quotation.findUniqueOrThrow({ where: { id: quote.id } });
  check("quote → ACCEPTED + ผูก saleId", quote2.status === "ACCEPTED" && !!quote2.saleId);
  p = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
  check("stock = 119", near(Number(p.stockQty), 119), `got ${p.stockQty}`);

  // ── 9. ยกเลิกบิลแรก (ขาย 10 คืนไปแล้ว 4) → ต้องคืนสต็อกแค่ 6 ที่ยังไม่ได้คืน ──
  console.log("\n9. cancelSale บิลที่รับคืนไปบางส่วนแล้ว (10 − 4)");
  const noReason = await callAction("cancelSale", { saleId: sale1.id, reason: "" });
  check("ยกเลิกโดยไม่มีเหตุผล → ถูกปฏิเสธ", noReason.includes("ກະລຸນາໃສ່ເຫດຜົນ"));
  await callAction("cancelSale", { saleId: sale1.id, reason: "E2E ຍົກເລີກ", refundMethod: "CASH" });
  const s1c = await prisma.sale.findUniqueOrThrow({ where: { id: sale1.id }, include: { payments: true } });
  check("บิล CANCELLED", s1c.status === "CANCELLED");
  const cancelRefund = s1c.payments.filter((x) => Number(x.amount) < 0).map((x) => Number(x.amount));
  check("คืนเงินสดที่ยังถือไว้ 60,000 (100,000 − คืนตอนรับคืน 40,000)", cancelRefund.some((a) => near(a, -60000)), `got ${cancelRefund.join(",")}`);
  p = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
  check("stock = 125 (119 + 6)", near(Number(p.stockQty), 125), `got ${p.stockQty}`);
  const audits = await prisma.auditLog.findMany({
    where: { refId: { in: [sale1.id, product.id] } }, select: { action: true },
  });
  const actions = new Set(audits.map((a) => a.action));
  check(
    "audit log: stock.adjust + sale.return + sale.cancel",
    ["stock.adjust", "sale.return", "sale.cancel"].every((a) => actions.has(a)),
    `got ${[...actions].join(",")}`
  );

  // ── 11. ใบสั่งขาย: จองสต็อก → POS ขายส่วนที่จองไม่ได้ → ออกบินบางส่วน → ยกเลิก ปล่อยจอง ──
  console.log("\n11. sales order (จองสต็อก + ส่งเป็นงวด)");
  await callAction("adjustStock", { productId: product.id, actualQty: 20 });
  await callAction("createQuotation", {
    customerId: customer.id, discount: 0,
    items: [{ productId: product.id, unitId: unit.id, qty: 20, unitPrice: 10000 }],
  });
  const soQuote = await prisma.quotation.findFirstOrThrow({
    where: { customerId: customer.id, status: "OPEN" }, orderBy: { createdAt: "desc" },
  });
  await callAction("createSalesOrderFromQuote", soQuote.id);
  const so = await prisma.salesOrder.findFirstOrThrow({ where: { quotationId: soQuote.id }, include: { items: true } });
  const soQuote2 = await prisma.quotation.findUniqueOrThrow({ where: { id: soQuote.id } });
  check("SO OPEN 20 เส้น + quote ACCEPTED", so.status === "OPEN" && near(Number(so.items[0].qtyBase), 20) && soQuote2.status === "ACCEPTED");
  const blocked = await callAction("createSale", {
    customerId: null, discount: 0,
    items: [{ productId: product.id, unitId: unit.id, qty: 1, unitPrice: 10000 }],
    payments: [{ method: "CASH", currency: "LAK", amountReceived: 10000 }],
  });
  check("POS ขายสต็อกที่ถูกจองไม่ได้ (20 − 20 = 0)", blocked.includes("ສິນຄ້າໝົດ"));
  await callAction("invoiceSalesOrder", {
    orderId: so.id, lines: [{ itemId: so.items[0].id, qty: 8 }],
    payments: [{ method: "TRANSFER", currency: "LAK", amountReceived: 30000 }],
  });
  const soAfter = await prisma.salesOrder.findUniqueOrThrow({ where: { id: so.id }, include: { items: true, sales: true } });
  const soSale = soAfter.sales[0];
  check(
    "ออกบิน 8/20 → PARTIAL, บิล WHOLESALE 80,000 ค้าง 50,000",
    soAfter.status === "PARTIAL" && near(Number(soAfter.items[0].deliveredQty), 8) && !!soSale &&
      soSale.channel === "WHOLESALE" && near(Number(soSale.total), 80000) && soSale.paymentStatus === "PARTIAL",
    `status ${soAfter.status} sale ${soSale?.total}`
  );
  p = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
  check("stock = 12 หลังส่ง 8", near(Number(p.stockQty), 12), `got ${p.stockQty}`);
  await callAction("cancelSalesOrder", so.id);
  await callAction("createSale", {
    customerId: null, discount: 0,
    items: [{ productId: product.id, unitId: unit.id, qty: 1, unitPrice: 10000 }],
    payments: [{ method: "CASH", currency: "LAK", amountReceived: 10000 }],
  });
  p = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
  check("ยกเลิก SO → ปล่อยจอง ขายหน้าร้านได้ (stock 11)", near(Number(p.stockQty), 11), `got ${p.stockQty}`);

  // ── 12. นับสต็อก: นับได้น้อยกว่า 2 → โพสต์ → ปรับเฉพาะรายการที่นับ ──
  console.log("\n12. stock count");
  const before12 = Number((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stockQty);
  await callAction("startStockCount", { note: "E2E COUNT", categoryId: cat.id });
  const sc = await prisma.stockCount.findFirstOrThrow({ where: { note: "E2E COUNT" }, include: { items: true } });
  const scItem = sc.items.find((i) => i.productId === product.id)!;
  check("snapshot ระบบ = สต็อกตอนเริ่ม", !!scItem && near(Number(scItem.systemQty), before12));
  await callAction("saveCountedQty", { countId: sc.id, entries: [{ itemId: scItem.id, countedQty: before12 - 2 }] });
  const otherBefore = await prisma.product.findMany({ where: { id: { in: sc.items.filter((i) => i.productId !== product.id).map((i) => i.productId) } }, select: { id: true, stockQty: true } });
  await callAction("postStockCount", sc.id);
  p = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
  const sc2 = await prisma.stockCount.findUniqueOrThrow({ where: { id: sc.id } });
  check(`โพสต์ → stock ${before12 - 2} + POSTED`, near(Number(p.stockQty), before12 - 2) && sc2.status === "POSTED", `got ${p.stockQty}`);
  const otherAfter = await prisma.product.findMany({ where: { id: { in: otherBefore.map((x) => x.id) } }, select: { id: true, stockQty: true } });
  check("สินค้าที่ไม่ได้นับ ไม่ถูกแตะ", otherBefore.every((b) => near(Number(otherAfter.find((a) => a.id === b.id)!.stockQty), Number(b.stockQty))));

  // ── 14. ขนส่ง: รถ → จัดเที่ยว 2 บิล → ส่งแล้ว (+รูป) / ส่งไม่ได้ → เที่ยวจบ + ค่าน้ำมัน ──
  console.log("\n14. delivery");
  await callAction("saveVehicle", { plate: "E2E-1", name: "E2E ລົດ", capacityKg: 1000, isActive: true });
  const vehicle = await prisma.vehicle.findUniqueOrThrow({ where: { plate: "E2E-1" } });
  for (const addr of ["E2E ບ້ານ ກ", "E2E ບ້ານ ຂ"]) {
    await callAction("createSale", {
      customerId: null, discount: 0, shipAddress: addr,
      items: [{ productId: product.id, unitId: unit.id, qty: 1, unitPrice: 10000 }],
      payments: [{ method: "CASH", currency: "LAK", amountReceived: 10000 }],
    });
  }
  const dSales = await prisma.sale.findMany({ where: { shipAddress: { startsWith: "E2E ບ້ານ" } }, orderBy: { shipAddress: "asc" } });
  check("บิลมีที่อยู่ → รอจัดส่ง", dSales.length === 2 && dSales.every((x) => x.deliveryStatus === "PENDING"));
  await callAction("createTrip", { vehicleId: vehicle.id, driverId: admin.id, date: new Date().toISOString().slice(0, 10), saleIds: dSales.map((x) => x.id) });
  const trip = await prisma.deliveryTrip.findFirstOrThrow({ where: { vehicleId: vehicle.id }, include: { stops: { orderBy: { seq: "asc" } } } });
  check("เที่ยว PLANNED 2 จุด ตามลำดับ", trip.status === "PLANNED" && trip.stops.length === 2 && trip.stops[0].saleId === dSales[0].id);
  const assigned = await prisma.notification.count({ where: { userId: admin.id, type: "trip.assigned", title: trip.code } });
  check("แจ้งเตือนคนขับ", assigned === 1);
  const dup = await callAction("createTrip", { vehicleId: vehicle.id, driverId: admin.id, date: new Date().toISOString().slice(0, 10), saleIds: [dSales[0].id] });
  check("บิลที่อยู่ในเที่ยวแล้ว จัดซ้ำไม่ได้", dup.includes("ໂຫຼດໜ້າໃໝ່"));
  const png = new Blob([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64")], { type: "image/png" });
  const dres = await callActionForm("deliverStop", { stopId: trip.stops[0].id, receiverName: "E2E ຜູ້ຮັບ", photo: new File([png], "p.png", { type: "image/png" }) });
  if (process.env.DEBUG) console.log(dres.slice(0, 400));
  const st1 = await prisma.deliveryStop.findUniqueOrThrow({ where: { id: trip.stops[0].id }, include: { proofs: true } });
  const ds1 = await prisma.sale.findUniqueOrThrow({ where: { id: dSales[0].id } });
  check("ส่งแล้ว + รูปหลักฐาน + บิล DELIVERED", st1.status === "DELIVERED" && st1.proofs.length === 1 && ds1.deliveryStatus === "DELIVERED" && !!ds1.deliveredAt);
  await callAction("failStop", { stopId: trip.stops[1].id, reason: "E2E ບໍ່ມີຄົນຢູ່" });
  const trip2 = await prisma.deliveryTrip.findUniqueOrThrow({ where: { id: trip.id } });
  const ds2 = await prisma.sale.findUniqueOrThrow({ where: { id: dSales[1].id } });
  check("ส่งไม่ได้ → บิลกลับไปรอส่ง, เที่ยว DONE", ds2.deliveryStatus === "PENDING" && trip2.status === "DONE" && !!trip2.finishedAt);
  await callAction("addVehicleCost", { vehicleId: vehicle.id, tripId: trip.id, date: new Date().toISOString().slice(0, 10), type: "FUEL", amount: 50000, method: "CASH" });
  const vc = await prisma.vehicleCost.findFirstOrThrow({ where: { vehicleId: vehicle.id } });
  const vcJe = await prisma.journalEntry.findFirst({ where: { refType: "vehicleCost", refId: vc.id }, include: { lines: { include: { account: true } } } });
  check("ค่าน้ำมัน → ลงบัญชี Dr 5301", !!vcJe && vcJe.lines.some((l) => l.account.code === "5301" && near(Number(l.debit), 50000)));

  // ── 15. HR: พนักงาน → บัญชี login, ลงเวลา, ลาพัก, เงินเดือน → ลงบัญชี ──
  console.log("\n15. hr");
  await callAction("saveDepartment", { name: "E2E ພະແນກ" });
  const dept = await prisma.department.findUniqueOrThrow({ where: { name: "E2E ພະແນກ" } });
  await callAction("saveEmployee", { name: "E2E ພະນັກງານ", departmentId: dept.id, baseSalary: 2600000 });
  const emp = await prisma.employee.findFirstOrThrow({ where: { name: "E2E ພະນັກງານ" }, include: { user: true } });
  check(`พนักงานใหม่ ${emp.code} + บัญชี login อัตโนมัติ`, /^E-\d{3}$/.test(emp.code) && !!emp.user && emp.user.username === emp.code.toLowerCase());
  const todayUtc = new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()));
  const hadAttendance = admin.employeeId ? await prisma.attendance.findUnique({ where: { employeeId_date: { employeeId: admin.employeeId, date: todayUtc } } }) : null;
  if (admin.employeeId && !hadAttendance) {
    await callAction("checkIn", null);
    const again = await callAction("checkIn", null);
    await callAction("checkOut", null);
    const att = await prisma.attendance.findUnique({ where: { employeeId_date: { employeeId: admin.employeeId, date: todayUtc } } });
    check("ลงเวลาเข้า/ออก (เข้าซ้ำไม่ได้)", !!att?.checkOut && again.includes("ລົງເວລາເຂົ້າແລ້ວ"));
  }
  await callAction("requestLeave", { type: "SICK", startDate: "2027-03-01", endDate: "2027-03-03", reason: "E2E LEAVE" });
  const myLeave = await prisma.leaveRequest.findFirstOrThrow({ where: { reason: "E2E LEAVE" } });
  await callAction("decideLeave", { id: myLeave.id, approve: true });
  const myLeave2 = await prisma.leaveRequest.findUniqueOrThrow({ where: { id: myLeave.id } });
  check("ขอลา 3 วันทำงาน → อนุมัติ", Number(myLeave.days) === 3 && myLeave2.status === "APPROVED");
  await prisma.leaveRequest.create({
    data: { employeeId: emp.id, type: "UNPAID", startDate: new Date("2027-02-01T00:00:00Z"), endDate: new Date("2027-02-02T00:00:00Z"), days: 2, status: "APPROVED", reason: "E2E UNPAID" },
  });
  await callAction("createPayrollRun", { year: 2027, month: 2 });
  const prun = await prisma.payrollRun.findUniqueOrThrow({ where: { year_month: { year: 2027, month: 2 } }, include: { payslips: true } });
  const slip = prun.payslips.find((x) => x.employeeId === emp.id)!;
  check("สลิป: 2,600,000 − 2 วันลาไม่รับเงิน = 2,400,000", !!slip && near(Number(slip.net), 2400000), `got ${slip?.net}`);
  await callAction("updatePayslip", { id: slip.id, additions: 100000, deductions: 0 });
  const slip2 = await prisma.payslip.findUniqueOrThrow({ where: { id: slip.id } });
  check("เพิ่มค่าคอม 100,000 → 2,500,000", near(Number(slip2.net), 2500000));
  await callAction("approvePayrollRun", prun.id);
  await callAction("payPayrollRun", { id: prun.id, method: "TRANSFER" });
  const prun2 = await prisma.payrollRun.findUniqueOrThrow({ where: { id: prun.id }, include: { payslips: true } });
  const runTotal = prun2.payslips.reduce((sum, x) => sum + Number(x.net), 0);
  const pje = await prisma.journalEntry.findMany({ where: { refType: "payroll", refId: prun.id }, include: { lines: { include: { account: true } } } });
  const pl = pje.flatMap((e) => e.lines);
  const sumAcc = (code: string) => pl.filter((l) => l.account.code === code).reduce((sum, l) => sum + Number(l.debit) - Number(l.credit), 0);
  check("อนุมัติ+จ่าย → Dr เงินเดือน, เงินเดือนค้างจ่าย = 0", prun2.status === "PAID" && near(sumAcc("5401"), runTotal) && near(sumAcc("2201"), 0) && near(sumAcc("1102"), -runTotal));
  const tv = emp.user!.tokenVersion;
  await callAction("saveEmployee", { id: emp.id, name: emp.name, departmentId: dept.id, baseSalary: 2600000, status: "RESIGNED" });
  const resignedUser = await prisma.user.findUniqueOrThrow({ where: { id: emp.user!.id } });
  check("ลาออก → บังคับออกจากระบบ (tokenVersion +1)", resignedUser.tokenVersion === tv + 1);

  // ── 10. ปิดกะ: นับได้เท่ากับที่ระบบคิด → ผลต่าง 0 ──
  if (e2eOpenedShift) {
    console.log("\n10. closeShift");
    const cashPays = await prisma.payment.findMany({
      where: { userId: admin.id, method: "CASH", paidAt: { gte: shift!.openedAt } },
    });
    const expected = 100000 + cashPays.reduce((sum, x) => sum + Number(x.amount), 0);
    await callAction("closeShift", { shiftId: shift!.id, closingCash: expected });
    const closed = await prisma.cashShift.findUniqueOrThrow({ where: { id: shift!.id } });
    check(
      `ปิดกะ expected = ${expected} และนับได้ตรง`,
      closed.status === "CLOSED" && near(Number(closed.expectedCash), expected) && near(Number(closed.closingCash), expected),
      `got expected ${closed.expectedCash}`
    );
  }

  // ── 13. บัญชีคู่: ทุกเหตุการณ์ลงบัญชีอัตโนมัติ + จ่ายผู้สะหนอง + ค่าใช้จ่าย ──
  console.log("\n13. accounting (double-entry)");
  await callAction("paySupplier", { supplierId: supplier.id, method: "TRANSFER", amount: 100000 });
  const expAcc = await prisma.account.findUniqueOrThrow({ where: { code: "5301" } });
  await callAction("saveExpense", { date: new Date().toISOString().slice(0, 10), accountId: expAcc.id, method: "CASH", amount: 25000, note: "E2E EXP" });
  const exp = await prisma.expense.findFirstOrThrow({ where: { note: "E2E EXP" } });
  await callAction("deleteExpense", exp.id);
  const entries = await prisma.journalEntry.findMany({
    where: { createdAt: { gte: t0 } },
    include: { lines: { include: { account: { select: { code: true } } } } },
  });
  const unbalanced = entries.filter((e) => {
    const d = e.lines.reduce((s, l) => s + Number(l.debit), 0);
    const c = e.lines.reduce((s, l) => s + Number(l.credit), 0);
    return Math.abs(d - c) > 0.005;
  });
  check(`ทุกรายการ Dr = Cr (${entries.length} รายการ)`, entries.length > 0 && unbalanced.length === 0, unbalanced.map((e) => e.code).join(","));
  const refs = (type: string, id: string) => entries.filter((e) => e.refType === type && e.refId === id).length;
  check("บิลแรก: ขาย + รับคืน + ยกเลิก = 3 รายการ", refs("sale", sale1.id) === 3, `got ${refs("sale", sale1.id)}`);
  check("บิลเชื่อ: ขาย + รับชำระ 2 ครั้ง = 3 รายการ", refs("sale", sale2.id) === 3, `got ${refs("sale", sale2.id)}`);
  check("รับเครื่อง 2 งวด = 2 รายการ", refs("purchase", po.id) === 2, `got ${refs("purchase", po.id)}`);
  check("ปรับสต็อก/นับสต็อก ลงบัญชี", refs("stock", product.id) >= 3, `got ${refs("stock", product.id)}`);
  const net = (code: string) =>
    Math.round(entries.flatMap((e) => e.lines).filter((l) => l.account.code === code).reduce((s, l) => s + Number(l.debit) - Number(l.credit), 0) * 100) / 100;
  check("เจ้าหนี้ = รับ 400,000 − จ่าย 100,000", near(net("2101"), -300000), `got ${net("2101")}`);
  const expNet = entries.filter((e) => e.refType === "expense" && e.refId === exp.id).flatMap((e) => e.lines).reduce((s, l) => s + Number(l.debit) - Number(l.credit), 0);
  check("ลบค่าใช้จ่าย → กลับรายการ (2 รายการ หักล้างกัน)", near(expNet, 0) && refs("expense", exp.id) === 2);
  const all = await prisma.journalLine.aggregate({ _sum: { debit: true, credit: true } });
  check("งบทดลองทั้งระบบสมดุล", near(Number(all._sum.debit ?? 0), Number(all._sum.credit ?? 0)));

  // ── ledger สมดุล: balance ล่าสุดต้องเท่า stockQty ──
  p = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
  const lastMove = await prisma.stockMovement.findFirstOrThrow({
    where: { productId: product.id }, orderBy: { createdAt: "desc" },
  });
  check("ledger balance ตรงกับ stockQty", near(Number(lastMove.balance), Number(p.stockQty)));

  console.log(`\n=== ผล: ผ่าน ${passed} / ไม่ผ่าน ${failed} ===`);

  await cleanup();
  if (failed > 0) process.exit(1);
}

if (process.argv.includes("--cleanup")) {
  cleanup()
    .catch((e) => { console.error(e); process.exit(1); })
    .finally(() => prisma.$disconnect());
} else {
  let ok = false;
  main()
    .then(() => { ok = true; })
    .catch((e) => { console.error(e); process.exitCode = 1; })
    // ລົ້ມກາງທາງ → ຍັງລ້າງຂໍ້ມູນທົດສອບ (ຖ້າສຳເລັດ main ລ້າງແລ້ວ)
    .finally(async () => {
      if (!ok) await cleanup().catch((e) => console.error("cleanup failed:", e));
      await prisma.$disconnect();
    });
}
