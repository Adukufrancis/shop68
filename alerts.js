import * as L from './lib.js';

/** Emails the owner when a new order or booking arrives (after payment, for online ones). Never throws. */
export function makeAlerts({ db, send, publicUrl = () => process.env.PUBLIC_URL || '' }) {
  return async function newSale(table, id) {
    try {
      const row = await db.one(`SELECT x.*, b.name AS biz_name, b.slug, o.email, o.alerts, o.name AS owner_name FROM ${table === 'bookings' ? 'bookings' : 'orders'} x
        JOIN businesses b ON b.id = x.business_id JOIN owners o ON o.id = b.owner_id WHERE x.id = $1`, [id]);
      if (!row || !row.alerts || !L.emailOk(row.email) || row.status !== 'new') return;
      const base = publicUrl().replace(/\/$/, '');
      if (table === 'bookings') {
        const t = L.lagos(row.starts_at), when = `${L.dayLabel(t.date)} at ${L.clock(t.minutes)}`;
        await send({
          to: row.email, subject: `New booking: ${row.service_name}, ${when}`,
          lines: [`${row.customer_name} booked ${row.service_name} for ${when}.`, `Price ${L.naira(row.price_kobo).replace('₦', 'N')}${row.deposit_kobo ? `, deposit paid online` : ''}. Phone ${L.phoneShown(row.customer_phone)}.`, row.note ? `Note: ${row.note}` : ''].filter(Boolean),
          link: base && { text: 'Open your bookings', href: `${base}/admin/sales` },
        });
      } else {
        const what = row.items.map((i) => `${i.qty} x ${i.name}`).join(', ');
        const how = { online: 'Paid with Paystack', transfer: 'Paying by bank transfer (check your bank app before you deliver)', delivery: 'Paying on delivery' }[row.pay_method];
        await send({
          to: row.email, subject: `New order ${row.code}: N${(row.total_kobo / 100).toLocaleString('en-NG')} from ${row.customer_name}`,
          lines: [`${row.customer_name} ordered ${what}.`, `Total N${(row.total_kobo / 100).toLocaleString('en-NG')}. ${how}.`,
            row.area_name ? `Delivery to ${row.area_name}: ${row.address}` : 'Pick-up', `Phone ${L.phoneShown(row.customer_phone)}.`, row.note ? `Note: ${row.note}` : ''].filter(Boolean),
          link: base && { text: 'Open the order', href: `${base}/admin/sales/${row.id}` },
        });
      }
    } catch (e) { console.error('alert', e.message); }
  };
}
