import { Injectable } from "@nestjs/common";
import { Prisma } from "@one/domain/generated/prisma/client";
import type { ActionResult } from "@one/domain/result";
import { audit } from "@one/domain/audit";
import { AccountingError, postJournal } from "@one/domain/accounting/posting";
import { cancelLines, returnLines } from "@one/domain/accounting/journal";
import { getExchangeRates, getSettings, posMaxDiscountPct } from "@one/domain/settings";
import { moveStock, moveStockMany } from "@one/domain/warehouse/stock";
import { getOpenShift } from "@one/domain/retail/shift";
import { previewReturn } from "@one/domain/sales/returns";
import { nextCode } from "@one/domain/codes";
import { notify } from "@one/domain/notify";
import { recordSale, type SaleResult } from "@one/domain/sales/record";
import { applySalePayment } from "@one/domain/sales/payment";
import { canApp } from "@one/domain/access/permissions";
import { parseDeliveryDate, saleSchema, shippingSchema } from "@one/domain/sales/schema";
import { cancelSchema, paymentSchema, returnSchema, type CancelResult, type PaymentResult, type ReturnResult } from "@one/domain/sales/inputs";
import { previewCancel } from "@one/domain/sales/cancel";
import { orderStatusAfter } from "@one/domain/wholesale/order";
import { PrismaService } from "../core/prisma.service";
import type { ApiUser } from "../core/auth/session.guard";

/** ບິນຂາຍ: ຂາຍໃນ POS, ແກ້ຂໍ້ມູນຈັດສົ່ງ, ສົ່ງແລ້ວ, ຮັບຄືນ, ຍົກເລີກ, ຮັບຊຳລະໜີ້ */
@Injectable()
export class SalesService {
  constructor(private readonly prisma: PrismaService) {}

  /** ຂາຍໃນ POS: ຕ້ອງມີກະເປີດ · ສະຕັອກທີ່ໃບສັ່ງຂາຍຈອງໄວ້ ຂາຍໜ້າຮ້ານບໍ່ໄດ້ */
  async create(user: ApiUser, input: unknown): Promise<SaleResult> {
    const parsed = saleSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };

    // ໃບສະເໜີຂອງລູກຄ້າໂຄງການ ຂາຍໜ້າຮ້ານບໍ່ໄດ້ (ໜ້າຮ້ານບໍ່ຂາຍລາຄາໂຄງການ) → ອອກບິນຜ່ານໃບສັ່ງຂາຍ
    if (parsed.data.quoteId) {
      const q = await this.prisma.quotation.findUnique({ where: { id: parsed.data.quoteId }, select: { customer: { select: { priceTier: true } } } });
      if (q?.customer?.priceTier === "PROJECT") return { ok: false, error: "ໃບສະເໜີຂອງລູກຄ້າໂຄງການ ຂາຍໜ້າຮ້ານບໍ່ໄດ້ — ອອກບິນຜ່ານໃບສັ່ງຂາຍ" };
    }

    // ເງິນສົດທີ່ຮັບຈະນັບເຂົ້າກະນີ້
    const shift = await getOpenShift(this.prisma, user.id);
    if (!shift) return { ok: false, error: "ກະລຸນາເປີດກະກ່ອນຂາຍ" };

    // ຂາຍເກີນສະຕັອກພ້ອມຂາຍ: ສະເພາະຜູ້ຈັດການໜ້າຮ້ານ ທີ່ໝາຍອະນຸຍາດ
    const allowOversell = parsed.data.allowOversell === true && canApp(user.access, "retail", "MANAGE");
    // ລາຄາ / ສ່ວນຫຼຸດ: ເກີນ % ທີ່ຕັ້ງໄວ້ ຫຼືຕ່ຳກວ່າຕົ້ນທຶນ → ສະເພາະຜູ້ຈັດການໜ້າຮ້ານ ທີ່ໝາຍອະນຸຍາດ
    const priceCheck = {
      maxPct: posMaxDiscountPct(await getSettings(this.prisma)),
      allowOverride: parsed.data.allowPriceOverride === true && canApp(user.access, "retail", "MANAGE"),
    };
    const res = await recordSale(this.prisma, user.id, parsed.data, { shiftId: shift.id, stockCheck: { allowOversell }, priceCheck });
    if (!res.ok) return res;

    return res;
  }

  /** ແກ້ໄຂຂໍ້ມູນຈັດສົ່ງຍ້ອນຫຼັງ — ກໍລະນີລືມປ້ອນຕອນຂາຍ ບໍ່ຕ້ອງຍົກເລີກບິນ */
  async updateShipping(id: string, input: unknown): Promise<ActionResult> {
    const parsed = shippingSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ" };
    const { customerName, shipAddress, shipPhone, transport, vehicleNo, deliveryDate } =
      parsed.data;
    const deliveryDateAt = parseDeliveryDate(deliveryDate);
    const needsDelivery = Boolean(
      deliveryDateAt || shipAddress || transport || vehicleNo
    );
    try {
      const sale = await this.prisma.sale.findUniqueOrThrow({
        where: { id },
        select: { deliveryStatus: true },
      });
      await this.prisma.sale.update({
        where: { id },
        data: {
          customerName: customerName || null,
          shipAddress: shipAddress || null,
          shipPhone: shipPhone || null,
          transport: transport || null,
          vehicleNo: vehicleNo || null,
          deliveryDate: deliveryDateAt,
          // ສົ່ງແລ້ວ = ຄົງສະຖານະໄວ້ / ນອກນັ້ນຄິດໃໝ່ຕາມຂໍ້ມູນຈັດສົ່ງ
          ...(sale.deliveryStatus !== "DELIVERED" && {
            deliveryStatus: needsDelivery ? "PENDING" : "NONE",
          }),
        },
      });
    } catch {
      return { ok: false, error: "ບັນທຶກບໍ່ສຳເລັດ" };
    }
    return { ok: true };
  }

  /** ຢືນຢັນວ່າສົ່ງເຄື່ອງແລ້ວ — ພະນັກງານຈັດສົ່ງກົດຫຼັງສົ່ງສຳເລັດ */
  async markDelivered(id: string): Promise<ActionResult> {
    try {
      const sale = await this.prisma.sale.findUniqueOrThrow({
        where: { id },
        select: { status: true, deliveryStatus: true },
      });
      if (sale.status !== "COMPLETED")
        return { ok: false, error: "ບິນນີ້ຖືກຍົກເລີກແລ້ວ" };
      if (sale.deliveryStatus === "DELIVERED")
        return { ok: false, error: "ບິນນີ້ສົ່ງແລ້ວ" };
      await this.prisma.sale.update({
        where: { id },
        data: { deliveryStatus: "DELIVERED", deliveredAt: new Date() },
      });
    } catch {
      return { ok: false, error: "ບັນທຶກບໍ່ສຳເລັດ" };
    }
    return { ok: true };
  }

  /**
   * ຮັບຄືນສິນຄ້າບາງລາຍການ → ໃບຮັບຄືນ RT- (ເຫດຜົນ + ລາຍການ).
   * ຂອງດີກັບເຂົ້າສະຕັອກ, ຂອງເສຍບໍ່ກັບ (ຕົ້ນທຶນລົງ 5201). ຫຼຸດໜີ້ກ່ອນ ແລ້ວຄືນສ່ວນທີ່ຈ່າຍເກີນ.
   * ຄືນເງິນສົດ → ຕ້ອງມີກະເປີດ (ເງິນອອກຈາກລິ້ນຊັກ ຕ້ອງຖືກນັບໃນກະ)
   */
  async returnItems(user: ApiUser, input: unknown): Promise<ReturnResult> {
    const parsed = returnSchema.safeParse(input);
    if (!parsed.success) {
      const noteMissing = parsed.error.issues.some((i) => i.path[0] === "note");
      return { ok: false, error: noteMissing ? "ກະລຸນາໃສ່ໝາຍເຫດ (ເຫດຜົນອື່ນໆ)" : "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    }
    const { saleId, items, reason, note, refundMethod } = parsed.data;
    if (new Set(items.map((i) => i.saleItemId)).size !== items.length) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };

    let refundLak = 0;
    let code = "";
    try {
      await this.prisma.$transaction(async (tx) => {
        // ລັອກບິນ: 2 ຄົນຮັບຄືນບິນດຽວກັນພ້ອມກັນ → ຄົນທີສອງເຫັນຈຳນວນທີ່ຄືນແລ້ວ
        await tx.$queryRaw`SELECT id FROM sales WHERE id = ${saleId} FOR UPDATE`;
        const sale = await tx.sale.findUniqueOrThrow({
          where: { id: saleId },
          include: { items: true },
        });
        if (sale.status !== "COMPLETED") throw new Error("CANCELLED");

        const rows = items.map((ret) => {
          const si = sale.items.find((x) => x.id === ret.saleItemId);
          if (!si) throw new Error("NOT_FOUND");
          const remaining = Number(si.qty) - Number(si.returnedQty);
          if (ret.qty > remaining + 1e-9) throw new Error("OVER");
          // ຫົວໜ່ວຍຖານຕາມສັດສ່ວນ
          const qtyBase = (Number(si.qtyBase) / Number(si.qty)) * ret.qty;
          return {
            si,
            qty: ret.qty,
            qtyBase,
            restock: ret.restock,
            cost: Number((Number(si.costBase) * qtyBase).toFixed(2)),
          };
        });

        const p = previewReturn(
          {
            subtotal: Number(sale.subtotal),
            discount: Number(sale.discount),
            total: Number(sale.total),
            paidAmount: Number(sale.paidAmount),
          },
          rows.map((r) => ({ unitPrice: Number(r.si.unitPrice), qty: r.qty }))
        );
        refundLak = p.refund;
        const refundBy = refundLak > 0 ? refundMethod : null;
        let shiftId: string | null = null;
        if (refundBy === "CASH") {
          const shift = await getOpenShift(tx, user.id);
          if (!shift) throw new Error("NEED_SHIFT");
          shiftId = shift.id;
        }

        code = await nextCode(tx, "RT");
        const ret = await tx.saleReturn.create({
          data: {
            code,
            saleId: sale.id,
            userId: user.id,
            shiftId,
            reason,
            note: note || null,
            returnAmount: new Prisma.Decimal(p.returnAmount.toFixed(2)),
            refundLak: new Prisma.Decimal(refundLak.toFixed(2)),
            refundMethod: refundBy,
            items: {
              create: rows.map((r) => ({
                saleItemId: r.si.id,
                productId: r.si.productId,
                qty: r.qty,
                qtyBase: r.qtyBase,
                unitPrice: r.si.unitPrice,
                total: new Prisma.Decimal((Number(r.si.unitPrice) * r.qty).toFixed(2)),
                costBase: r.si.costBase,
                restock: r.restock,
              })),
            },
          },
        });

        for (const r of rows) {
          await tx.saleItem.update({
            where: { id: r.si.id },
            data: { returnedQty: { increment: r.qty } },
          });
          // ຂອງເສຍ → ບໍ່ກັບເຂົ້າສະຕັອກ
          if (r.restock) {
            await moveStock(tx, {
              productId: r.si.productId,
              userId: user.id,
              type: "RETURN",
              qtyBase: r.qtyBase,
              refType: "sale",
              refId: sale.id,
              note: `ຮັບຄືນ ${code} (${sale.code})`,
            });
          }
        }

        if (refundBy) {
          await tx.payment.create({
            data: {
              saleId: sale.id,
              userId: user.id,
              method: refundBy,
              currency: "LAK",
              amount: new Prisma.Decimal((-refundLak).toFixed(2)),
              note: `ຄືນເງິນ ${code}`,
            },
          });
        }
        await tx.sale.update({
          where: { id: sale.id },
          data: {
            subtotal: new Prisma.Decimal(p.newSubtotal.toFixed(2)),
            total: new Prisma.Decimal(p.newTotal.toFixed(2)),
            paidAmount: new Prisma.Decimal(p.newPaid.toFixed(2)),
            paymentStatus: p.newPaid >= p.newTotal ? "PAID" : p.newPaid > 0 ? "PARTIAL" : "UNPAID",
          },
        });
        const costScrapped = rows.filter((r) => !r.restock).reduce((s, r) => s + r.cost, 0);
        // ລົງບັນຊີ: ລາຍຮັບຫຼຸດ / ຄືນເງິນ + ໜີ້ຫຼຸດ · ຂອງດີກັບເຂົ້າສິນຄ້າ, ຂອງເສຍລົງ 5201 / ຕົ້ນທຶນຂາຍຫຼຸດ
        await postJournal(tx, {
          refType: "sale",
          refId: sale.id,
          memo: `ຮັບຄືນສິນຄ້າ ${code} (${sale.code})`,
          userId: user.id,
          lines: returnLines({
            oldTotal: Number(sale.total),
            oldPaid: Number(sale.paidAmount),
            newTotal: p.newTotal,
            newPaid: p.newPaid,
            refund: refundLak,
            refundMethod: refundBy ?? "CASH",
            costReturned: rows.filter((r) => r.restock).reduce((s, r) => s + r.cost, 0),
            costScrapped,
          }),
        });
        await audit(tx, {
          userId: user.id,
          action: "sale.return",
          refType: "sale",
          refId: sale.id,
          detail: { code: sale.code, returnCode: code, returnId: ret.id, reason, note, items, returnAmount: p.returnAmount, refundLak, refundMethod: refundBy },
        });
        if (costScrapped > 0) {
          await notify(tx, { app: "retail", level: "MANAGE", type: "return.scrap", subject: code, link: "/retail/returns" });
        }
      }, { timeout: 60_000, maxWait: 10_000 });
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      const msg =
        m === "OVER"
          ? "ຈຳນວນຄືນຫຼາຍກວ່າທີ່ຂາຍ"
          : m === "CANCELLED"
            ? "ບິນນີ້ຖືກຍົກເລີກແລ້ວ"
            : m === "NEED_SHIFT"
              ? "ກະລຸນາເປີດກະກ່ອນຄືນເງິນສົດ"
              : m === "NOT_FOUND"
                ? "ບໍ່ພົບລາຍການໃນບິນ"
                : e instanceof AccountingError
                  ? e.message
                  : "ບັນທຶກບໍ່ສຳເລັດ";
      return { ok: false, error: msg };
    }

    return { ok: true, code, refundLak };
  }

  /**
   * ຍົກເລີກບິນ (MANAGE): ຄືນສະຕັອກສ່ວນທີ່ຍັງບໍ່ໄດ້ຮັບຄືນ, ຄືນເງິນທີ່ຮ້ານຍັງຖືຢູ່ (ເງິນສົດຕ້ອງມີກະ — ຫັກອອກຈາກກະ),
   * ຍົກເລີກໜີ້ທີ່ເຫຼືອ, ຄືນຈຳນວນໃຫ້ໃບສັ່ງຂາຍ (ຖ້າອອກຈາກໃບສັ່ງ). ຫ້າມຖ້າບິນຢູ່ໃນຖ້ຽວຈັດສົ່ງທີ່ຍັງບໍ່ຈົບ
   */
  async cancel(user: ApiUser, input: unknown): Promise<CancelResult> {
    const parsed = cancelSchema.safeParse(input);
    if (!parsed.success) {
      const noReason = parsed.error.issues.some((i) => i.path[0] === "reason");
      return { ok: false, error: noReason ? "ກະລຸນາໃສ່ເຫດຜົນທີ່ຍົກເລີກ" : "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    }
    const { saleId: id, reason, refundMethod } = parsed.data;
    let refundLak = 0;
    let tripCode = "";
    try {
      await this.prisma.$transaction(async (tx) => {
        // ລັອກບິນ — 2 ຄົນຍົກເລີກພ້ອມກັນ ສຳເລັດຄັ້ງດຽວ
        await tx.$queryRaw`SELECT id FROM sales WHERE id = ${id} FOR UPDATE`;
        const sale = await tx.sale.findUnique({
          where: { id },
          include: { items: true, deliveryStops: { include: { trip: { select: { code: true, status: true } } } } },
        });
        if (!sale) throw new Error("NOT_FOUND");
        if (sale.status !== "COMPLETED") throw new Error("ALREADY_CANCELLED");
        const onTrip = sale.deliveryStops.find(
          (st) => st.status === "PENDING" && (st.trip.status === "PLANNED" || st.trip.status === "IN_PROGRESS")
        );
        if (onTrip) {
          tripCode = onTrip.trip.code;
          throw new Error("ON_TRIP");
        }

        const p = previewCancel(sale);
        refundLak = p.refund;
        const refundBy = refundLak > 0 ? refundMethod : null;
        // ຄືນເງິນສົດ → ຕ້ອງມີກະເປີດ (ເງິນອອກຈາກລິ້ນຊັກຖືກນັບໃນກະຂອງຜູ້ກົດ)
        if (refundBy === "CASH" && !(await getOpenShift(tx, user.id))) throw new Error("NEED_SHIFT");

        // ຄືນສະຕັອກສະເພາະສ່ວນທີ່ຍັງບໍ່ໄດ້ຮັບຄືນ (ສ່ວນທີ່ຮັບຄືນແລ້ວ ຄືນສະຕັອກໄປຕອນຮັບຄືນ)
        await moveStockMany(
          tx,
          sale.items
            .map((item, i) => ({
              productId: item.productId,
              userId: user.id,
              type: "RETURN" as const,
              qtyBase: p.backQtyBase[i],
              refType: "sale" as const,
              refId: sale.id,
              note: `ຍົກເລີກບິນ ${sale.code}`,
            }))
            .filter((m) => m.qtyBase > 1e-9)
        );
        await tx.sale.update({
          where: { id },
          data: { status: "CANCELLED", paidAmount: new Prisma.Decimal((Number(sale.paidAmount) - refundLak).toFixed(2)) },
        });
        if (refundBy) {
          await tx.payment.create({
            data: {
              saleId: sale.id,
              userId: user.id,
              method: refundBy,
              currency: "LAK",
              amount: new Prisma.Decimal((-refundLak).toFixed(2)),
              note: `ຄືນເງິນ ຍົກເລີກບິນ ${sale.code}`,
            },
          });
        }

        // ບິນຈາກໃບສັ່ງຂາຍ → ຄືນຈຳນວນທີ່ສົ່ງ (ສ່ວນທີ່ຍັງບໍ່ໄດ້ຮັບຄືນ) ໃຫ້ໃບສັ່ງ ເພື່ອຈອງ ແລະອອກບິນໃໝ່ໄດ້
        if (sale.salesOrderId) {
          const order = await tx.salesOrder.findUnique({ where: { id: sale.salesOrderId }, include: { items: true } });
          if (order && order.status !== "CANCELLED") {
            for (const item of sale.items) {
              let left = Number(item.qty) - Number(item.returnedQty);
              for (const oi of order.items.filter((x) => x.productId === item.productId && x.unitName === item.unitName)) {
                if (left <= 1e-9) break;
                const take = Math.min(left, Number(oi.deliveredQty));
                if (take <= 1e-9) continue;
                oi.deliveredQty = new Prisma.Decimal((Number(oi.deliveredQty) - take).toFixed(4));
                await tx.salesOrderItem.update({ where: { id: oi.id }, data: { deliveredQty: oi.deliveredQty } });
                left -= take;
              }
            }
            await tx.salesOrder.update({ where: { id: order.id }, data: { status: orderStatusAfter(order.items) } });
          }
        }

        // ລົງບັນຊີ: ກັບລາຍຮັບ (ສ່ວນທີ່ຄ້າງ → ລູກໜີ້, ສ່ວນທີ່ຈ່າຍແລ້ວ → ເງິນທີ່ຄືນ) + ຕົ້ນທຶນສ່ວນທີ່ຍັງບໍ່ຄືນ ກັບເຂົ້າສະຕັອກ
        await postJournal(tx, {
          refType: "sale",
          refId: sale.id,
          memo: `ຍົກເລີກບິນ ${sale.code}`,
          userId: user.id,
          lines: cancelLines({
            total: Number(sale.total),
            costUnreturned: p.costUnreturned,
            refund: refundLak,
            refundMethod: refundBy ?? "CASH",
          }),
        });
        await audit(tx, {
          userId: user.id,
          action: "sale.cancel",
          refType: "sale",
          refId: sale.id,
          detail: {
            code: sale.code,
            total: Number(sale.total),
            reason,
            refundLak,
            refundMethod: refundBy,
            debtCancelled: p.debtCancelled,
            salesOrderId: sale.salesOrderId,
          },
        });
      }, { timeout: 60_000, maxWait: 10_000 });
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      if (e instanceof AccountingError) return { ok: false, error: e.message };
      if (m === "ALREADY_CANCELLED") return { ok: false, error: "ບິນນີ້ຖືກຍົກເລີກແລ້ວ" };
      if (m === "NOT_FOUND") return { ok: false, error: "ບໍ່ພົບບິນ" };
      if (m === "NEED_SHIFT") return { ok: false, error: "ກະລຸນາເປີດກະກ່ອນຄືນເງິນສົດ" };
      if (m === "ON_TRIP") return { ok: false, error: `ບິນນີ້ຢູ່ໃນຖ້ຽວຈັດສົ່ງ ${tripCode} — ເອົາອອກຈາກຖ້ຽວກ່ອນ` };
      console.error("cancelSale failed:", e);
      return { ok: false, error: "ຍົກເລີກບິນບໍ່ສຳເລັດ" };
    }
    return { ok: true, refundLak };
  }

  /** ຮັບຊຳລະໜີ້ຈາກລູກໜີ້ — ຈ່າຍບາງສ່ວນ/ຫຼາຍງວດໄດ້ */
  async receivePayment(user: ApiUser, input: unknown): Promise<PaymentResult> {
    const parsed = paymentSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    const { saleId, method, currency, amountReceived, note } = parsed.data;

    let exchangeRate: number | null = null;
    let amountLak = amountReceived;
    if (currency !== "LAK") {
      const rates = await getExchangeRates(this.prisma);
      exchangeRate = rates[currency];
      if (!exchangeRate) return { ok: false, error: "ຍັງບໍ່ຕັ້ງເຣດແລກປ່ຽນ" };
      amountLak = amountReceived * exchangeRate;
    }

    let changeLak = 0;
    try {
      await this.prisma.$transaction(async (tx) => {
        const sale = await tx.sale.findUniqueOrThrow({
          where: { id: saleId },
          select: { status: true, total: true, paidAmount: true, code: true },
        });
        if (sale.status !== "COMPLETED") throw new Error("CANCELLED");
        const outstanding = Number(sale.total) - Number(sale.paidAmount);
        if (outstanding <= 0) throw new Error("ALREADY_PAID");

        // ຈ່າຍເກີນໜີ້ = ທອນຄືນ ບັນທຶກເທົ່າຍອດຄ້າງ
        const paidLak = Math.min(amountLak, outstanding);
        changeLak = Math.max(amountLak - outstanding, 0);
        // ລົງ Payment + ຍອດບິນ + ບັນຊີ (Dr ເງິນສົດ/ທະນາຄານ / Cr ລູກໜີ້) — ແກນດຽວກັບການຊຳລະລວມ
        await applySalePayment(tx, {
          sale: { id: saleId, code: sale.code, total: sale.total, paidAmount: sale.paidAmount },
          userId: user.id,
          method,
          currency,
          amountLak: paidLak,
          amountForeign: currency !== "LAK" ? amountReceived : null,
          exchangeRate,
          note,
        });
      });
    } catch (e) {
      const msg =
        e instanceof Error && e.message === "ALREADY_PAID"
          ? "ບິນນີ້ຈ່າຍຄົບແລ້ວ"
          : e instanceof Error && e.message === "CANCELLED"
            ? "ບິນນີ້ຖືກຍົກເລີກແລ້ວ"
            : e instanceof AccountingError
              ? e.message
              : "ບັນທຶກບໍ່ສຳເລັດ";
      return { ok: false, error: msg };
    }

    return { ok: true, changeLak };
  }
}
