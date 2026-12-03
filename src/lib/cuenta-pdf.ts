"use client";

import type { Client, Settings } from "./types";
import { fmtDate, fmtMoney, remitoNumber } from "./format";
import { chequeStatusLabel, methodLabel, type Account, type AccountMove } from "./cuentas";

/** Concepto y detalle de un movimiento, como se le muestran a la clienta. */
export function moveText(m: AccountMove, pointOfSale: string) {
  if (m.kind === "remito" && m.remito) {
    return {
      concept: `Remito N° ${remitoNumber(pointOfSale, m.remito.number)}`,
      detail: m.remito.dueDate ? `Vence ${fmtDate(m.remito.dueDate)}` : "Contado",
    };
  }
  if (m.kind === "pago" && m.payment) {
    const p = m.payment;
    const detail = [
      p.cheque && [p.cheque.bank, `N° ${p.cheque.number}`, `cobro ${fmtDate(p.cheque.due)}`].filter(Boolean).join(" · "),
      p.cheque?.status === "rechazado" && `${chequeStatusLabel.rechazado}: no descuenta`,
      p.notes,
    ]
      .filter(Boolean)
      .join(" · ");
    return { concept: `Pago · ${methodLabel[p.method]}`, detail };
  }
  return { concept: m.adjustment?.reason || "Ajuste", detail: "" };
}

const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const cuentaFileName = (client: Client, today = Date.now()) => {
  const d = new Date(today);
  return `cuenta-${slug(client.name) || "cliente"}-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.pdf`;
};

/** Estado del saldo en una línea: "Saldo $ 30.000 ($ 10.000 vencido)". */
export function balanceLine(acc: Account) {
  if (acc.balance < 0) return `Saldo a favor: ${fmtMoney(-acc.balance)}`;
  if (acc.balance === 0) return "Saldo: $ 0, estás al día";
  const extra = acc.overdue > 0 ? ` (${fmtMoney(acc.overdue)} vencido)` : acc.nextDue ? ` (próximo vencimiento ${fmtDate(acc.nextDue)})` : "";
  return `Saldo: ${fmtMoney(acc.balance)}${extra}`;
}

const INK: [number, number, number] = [34, 27, 38];
const GREY: [number, number, number] = [102, 93, 105];
const ACCENT: [number, number, number] = [184, 50, 106];
const LINE: [number, number, number] = [227, 216, 223];

/** Resumen de cuenta corriente en PDF: todos los movimientos, del más viejo al más nuevo, con el saldo acumulado. */
export async function buildCuentaPdf(client: Client, acc: Account, s: Settings, today = Date.now()): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 16;

  // Encabezado: marca a la izquierda, recuadro con el título y la fecha a la derecha.
  doc.setFont("times", "italic");
  doc.setFontSize(26);
  doc.setTextColor(...INK);
  doc.text(s.storeName || "almaymoda", M, 24);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...GREY);
  const info = [s.legalName, s.cuit && `CUIT ${s.cuit}`, s.address, [s.phone || s.whatsapp, s.email].filter(Boolean).join("  ·  ")].filter(Boolean) as string[];
  info.forEach((l, i) => doc.text(l, M, 31 + i * 4.2));

  const boxW = 64;
  const bx = W - M - boxW;
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.4);
  doc.roundedRect(bx, 12, boxW, 30, 2, 2);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...INK);
  doc.text("CUENTA CORRIENTE", bx + 5, 20);
  doc.setFontSize(10);
  doc.text("Resumen de movimientos", bx + 5, 27);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...GREY);
  doc.text(`Al ${fmtDate(today)}`, bx + 5, 35);

  // Cliente
  let y = 54;
  doc.setDrawColor(...LINE);
  doc.line(M, y - 6, W - M, y - 6);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...GREY);
  doc.text("CLIENTE", M, y);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...INK);
  doc.setFontSize(11);
  doc.text(client.name || "Cliente", M, y + 6);
  doc.setFontSize(9);
  doc.setTextColor(...GREY);
  const cust = [client.business, client.cuit && `CUIT/DNI ${client.cuit}`, [client.address, client.city].filter(Boolean).join(", "), client.phone].filter(Boolean) as string[];
  cust.forEach((l, i) => doc.text(l, M, y + 11 + i * 4.4));
  y += 14 + cust.length * 4.4;

  const body = acc.moves.map((m) => {
    const { concept, detail } = moveText(m, s.pointOfSale);
    return [fmtDate(m.at), concept, detail, m.debit > 0 ? fmtMoney(m.debit) : "", m.credit > 0 ? fmtMoney(m.credit) : "", fmtMoney(m.balance)];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M, bottom: 14 },
    head: [["Fecha", "Concepto", "Detalle", ...["Debe", "Haber", "Saldo"].map((content) => ({ content, styles: { halign: "right" as const } }))]],
    body: body.length ? body : [["", "Sin movimientos", "", "", "", ""]],
    styles: { font: "helvetica", fontSize: 8.5, textColor: INK, cellPadding: 2.2, lineColor: LINE, lineWidth: 0 },
    headStyles: { fillColor: INK, textColor: [255, 255, 255], fontStyle: "bold" },
    alternateRowStyles: { fillColor: [249, 245, 247] },
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 44 },
      2: { textColor: GREY },
      3: { cellWidth: 23, halign: "right" },
      4: { cellWidth: 23, halign: "right" },
      5: { cellWidth: 25, halign: "right", fontStyle: "bold" },
    },
    didDrawPage: () => {
      doc.setFillColor(...ACCENT);
      doc.rect(0, H - 6, W, 6, "F");
    },
  });

  // Totales
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 9;
  if (y > H - 40) {
    doc.addPage();
    doc.setFillColor(...ACCENT);
    doc.rect(0, H - 6, W, 6, "F");
    y = 24;
  }
  const rx = W - M;
  const row = (label: string, value: string, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(bold ? 12 : 9.5);
    doc.setTextColor(...(bold ? INK : GREY));
    doc.text(label, rx - 62, y);
    doc.text(value, rx, y, { align: "right" });
    y += bold ? 7 : 5.5;
  };
  row(acc.balance < 0 ? "Saldo a favor" : "Saldo actual", fmtMoney(Math.abs(acc.balance)), true);
  if (acc.overdue > 0) row("Vencido", fmtMoney(acc.overdue));
  if (acc.balance > 0 && acc.nextDue) row("Próximo vencimiento", fmtDate(acc.nextDue));

  // Número de página si son varias.
  const pages = doc.getNumberOfPages();
  if (pages > 1) {
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(...GREY);
      doc.text(`Página ${i} de ${pages}`, W - M, H - 9, { align: "right" });
    }
  }

  return doc.output("blob");
}

/** Texto para WhatsApp: saldo y los últimos movimientos. */
export function cuentaMessage(client: Client, acc: Account, s: Settings, today = Date.now(), maxMoves = 12) {
  const recent = acc.moves.slice(-maxMoves);
  const lines = recent.map((m) => {
    const { concept } = moveText(m, s.pointOfSale);
    const amount = m.debit > 0 ? `+ ${fmtMoney(m.debit)}` : m.credit > 0 ? `− ${fmtMoney(m.credit)}` : `${fmtMoney(m.payment?.amount ?? 0)} (rechazado)`;
    return `• ${fmtDate(m.at)} ${concept}: ${amount}`;
  });
  return [
    `Hola ${client.name}! Te pasamos el resumen de tu cuenta en ${s.storeName} al ${fmtDate(today)}.`,
    ...(lines.length
      ? ["", acc.moves.length > maxMoves ? `Últimos ${maxMoves} movimientos:` : "Movimientos:", ...lines]
      : []),
    "",
    balanceLine(acc),
    "",
    "Cualquier duda, avisanos. ¡Gracias!",
  ].join("\n");
}
