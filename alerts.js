import * as L from './lib.js';

const N = (k) => L.naira(k).replace('₦', 'N'); // plain "N" reads correctly in every email app

/** When a new order or booking arrives (after payment, for online ones), emails the owner and,
 *  if they left an email address, the customer. Never throws: an email failing never undoes a sale,
 *  and the order is always in the dashboard whether or not the email went. */
export function makeAlerts({ db, send, publicUrl = () => process.env.PUBLIC_URL || '' }) {
  return async function newSale(table, id) {
    try {
      const row = await db.one(`SELECT x.*, b.name AS biz_name, b.slug, b.address AS biz_address, b.whatsapp AS biz_phone, b.bank_name, b.bank_account_name, b.bank_account_no,
        o.email, o.alerts, o.name AS owner_name${table === 'bookings' ? '' : ", to_char(x.deliver_on, 'YYYY-MM-DD') AS deliver_day"} FROM ${table === 'bookings' ? 'bookings' : 'orders'} x
        JOIN businesses b ON b.id = x.business_id JOIN owners o ON o.id = b.owner_id WHERE x.id = $1`, [id]);
      if (!row || row.status !== 'new') return;
      const base = publicUrl().replace(/\/$/, ''), toOwner = row.alerts && L.emailOk(row.email), toCustomer = L.emailOk(row.customer_email);
      const ownerReply = L.emailOk(row.email) ? row.email : undefined;
      const jobs = [];
      if (table === 'bookings') {
        const t = L.lagos(row.starts_at), when = `${L.dayLabel(t.date)} at ${L.clock(t.minutes)}`;
        const left = row.price_kobo - (row.payment === 'paid' ? row.deposit_kobo : 0);
        if (toOwner) jobs.push(send({
          to: row.email, subject: `New booking ${row.code}: ${row.service_name}, ${when}`, from: row.biz_name,
          lines: [`${row.customer_name} booked ${row.service_name} for ${when}.`, row.note ? `Note: ${row.note}` : ''].filter(Boolean),
          rows: [['Booking code', row.code], ['Price', N(row.price_kobo)], ...(row.deposit_kobo ? [['Deposit', `${N(row.deposit_kobo)} ${row.payment === 'paid' ? 'paid on Paystack' : 'not paid'}`]] : []), ['Phone', L.phoneShown(row.customer_phone)]],
          link: base && { text: 'Open your bookings', href: `${base}/admin/sales` },
        }));
        if (toCustomer) jobs.push(send({
          to: row.customer_email, subject: `You're booked at ${row.biz_name}: ${when}`, from: row.biz_name, replyTo: ownerReply,
          lines: [`Hello ${String(row.customer_name).split(' ')[0]},`, `Your booking at ${row.biz_name} is in. Please arrive a few minutes early. If you need to change or cancel, contact ${row.biz_name} directly${row.biz_phone ? ` on ${L.phoneShown(row.biz_phone)}` : ''}.`],
          rows: [['Booking code', row.code], ['Service', row.service_name], ['When', when], ...(row.biz_address ? [['Where', row.biz_address]] : []), ['Price', N(row.price_kobo)],
            ...(row.deposit_kobo && row.payment === 'paid' ? [['Deposit paid', N(row.deposit_kobo)], ['To pay at the shop', N(left)]] : [])],
          link: base && { text: 'See your booking', href: `${base}/${row.slug}/b/${row.code}` },
        }));
      } else {
        const what = row.items.map((i) => `${i.qty} x ${i.name}`).join(', ');
        const how = { online: 'Paid with Paystack', transfer: 'Bank transfer', delivery: 'Pay on delivery' }[row.pay_method];
        const where = row.area_name ? `Delivery to ${row.area_name}` : 'Pick-up';
        const day = row.deliver_day ? L.dayLabel(row.deliver_day) : '';
        if (toOwner) jobs.push(send({
          to: row.email, subject: `New order ${row.code}: ${N(row.total_kobo)} from ${row.customer_name}`, from: row.biz_name,
          lines: [`${row.customer_name} ordered ${what}.`, row.pay_method === 'transfer' ? 'They chose bank transfer. Check your bank app before you deliver: alerts and screenshots can be faked.' : '', row.note ? `Note: ${row.note}` : ''].filter(Boolean),
          rows: [['Order code', row.code], ['Total', N(row.total_kobo)], ['Payment', how], [row.area_name ? 'Deliver to' : 'Pick-up', row.area_name ? `${row.area_name}: ${row.address}` : 'Customer will collect'], ...(day ? [['For', day]] : []), ['Phone', L.phoneShown(row.customer_phone)]],
          link: base && { text: 'Open the order', href: `${base}/admin/sales/${row.id}` },
        }));
        if (toCustomer) jobs.push(send({
          to: row.customer_email, subject: `Order ${row.code} at ${row.biz_name}: ${N(row.total_kobo)}`, from: row.biz_name, replyTo: ownerReply,
          lines: [`Hello ${String(row.customer_name).split(' ')[0]},`, `Thanks for your order. ${row.biz_name} has it and will confirm it with you${row.biz_phone ? `; you can reach them on ${L.phoneShown(row.biz_phone)}` : ''}.`,
            row.pay_method === 'transfer' && row.payment !== 'paid' ? `To pay, transfer ${N(row.total_kobo)} to ${row.bank_name}, ${row.bank_account_name}, ${row.bank_account_no}, with ${row.code} as the description.` : ''].filter(Boolean),
          rows: [['Order code', row.code], ['Items', what], [where, N(row.delivery_kobo || 0)], ...(day ? [['For', day]] : []), ['Total', N(row.total_kobo)], ['Payment', row.payment === 'paid' ? `${how}: paid` : how]],
          link: base && { text: 'See your order', href: `${base}/${row.slug}/o/${row.code}` },
        }));
      }
      await Promise.all(jobs);
    } catch (e) { console.error('alert', e.message); }
  };
}
