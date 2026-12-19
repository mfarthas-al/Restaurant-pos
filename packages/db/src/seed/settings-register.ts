// Generated from docs/15-settings-to-confirm.md (the settings register, DEC-084).
// Every value is an EXAMPLE until the product owner confirms it (DEC-064, DEC-090).
// settings-register.test.ts fails if this list and doc 15 drift apart.

export type RegisterEntry = { ref: string; name: string; example: string; level: string };

export const SETTINGS_REGISTER: RegisterEntry[] = [
  {
    ref: 'S-01',
    name: 'Discount approval limit per role (max % per order)',
    example:
      'Cashier: no-approval presets only · Shift manager 20% · Branch manager 50% · Owner 100%',
    level: 'Branch',
  },
  {
    ref: 'S-02',
    name: 'Discount preset availability windows',
    example: 'e.g. lunch promo 11:00–15:00, days, date range',
    level: 'Branch',
  },
  {
    ref: 'S-03',
    name: 'Drawer cash limit (prompts a safe drop)',
    example: 'Rs 50,000',
    level: 'Branch',
  },
  {
    ref: 'S-04',
    name: 'Paid-out amount needing a manager PIN',
    example: 'over Rs 2,000 (safe drops always need one)',
    level: 'Branch',
  },
  {
    ref: 'S-05',
    name: 'Shift variance needing a note',
    example: 'over Rs 500 short or over (new example, not yet on a board)',
    level: 'Branch',
  },
  {
    ref: 'S-06',
    name: 'Recount after expected cash is shown',
    example: 'always needs a manager PIN',
    level: 'Fixed',
  },
  {
    ref: 'S-07',
    name: 'Reprints',
    example: '1st reprint free; later reprints need a manager PIN',
    level: 'Branch',
  },
  { ref: 'S-08', name: '"Handed over" undo window', example: '2 minutes', level: 'Branch' },
  { ref: 'S-09', name: 'Opening float', example: 'Rs 10,000', level: 'Branch' },
  { ref: 'S-10', name: 'Wrong PIN attempts before lock', example: '5', level: 'Tenant' },
  {
    ref: 'S-11',
    name: 'Service charge rate',
    example: '10% (dine-in, table service)',
    level: 'Tenant / branch',
  },
  { ref: 'S-12', name: 'Card approval code required', example: 'yes', level: 'Fixed' },
  {
    ref: 'S-13',
    name: 'Card machines',
    example: 'Card machine 1 → Till 1, Card machine 2 → Till 2 (name, acquirer, till)',
    level: 'Branch',
  },
  {
    ref: 'S-14',
    name: 'Floats kept in the safe for the next day',
    example: 'Rs 10,000 per till (same as S-09)',
    level: 'Branch',
  },
  {
    ref: 'S-20',
    name: 'Kitchen screen offline → backup printer after',
    example: '30 s without heartbeat',
    level: 'Branch',
  },
  {
    ref: 'S-21',
    name: 'Station printer failure → backup printer',
    example: 'after the print fails (retries every 5 s)',
    level: 'Branch',
  },
  {
    ref: 'S-22',
    name: 'Station backup printer',
    example: 'Grill, Fry, Beverage → Packing printer; Packing → Till 1 printer',
    level: 'Branch',
  },
  {
    ref: 'S-23',
    name: 'Station kind',
    example: 'Grill, Fry: screen · Beverage: printer only · Packing: screen + printer',
    level: 'Branch',
  },
  {
    ref: 'S-24',
    name: 'Prep targets',
    example: 'Grill 4:00 · Fry 3:00 · Beverage 2:00 · Packing 6:00 per order',
    level: 'Branch (per station or item)',
  },
  {
    ref: 'S-25',
    name: 'Timer colours',
    example: 'amber at 75% of target, red at target',
    level: 'Tenant',
  },
  { ref: 'S-26', name: 'Recall window', example: '30 min', level: 'Branch' },
  {
    ref: 'S-27',
    name: 'Customer screen: ready highlight / safety timeout',
    example: '2 s highlight (chime optional) / removed after 15 min',
    level: 'Branch',
  },
  { ref: 'S-28', name: 'Void tone repeats until answered', example: 'yes', level: 'Branch' },
  {
    ref: 'S-40',
    name: 'Table service on/off; tents optional',
    example: 'table service on (secondary); tent number optional',
    level: 'Branch',
  },
  { ref: 'S-41', name: 'Long-seated table highlight', example: 'over 45 min', level: 'Branch' },
  {
    ref: 'S-42',
    name: 'Split bill limits',
    example: 'up to 10 checks / 2–10 equal parts',
    level: 'Fixed',
  },
  {
    ref: 'S-43',
    name: 'Pickup "not collected" after',
    example: '20 min from ready',
    level: 'Branch',
  },
  { ref: 'S-44', name: '"Keep" extends a pickup by', example: '10 min', level: 'Branch' },
  {
    ref: 'S-45',
    name: 'Phone pickup collect-time slots',
    example: 'as soon as ready (~15 min), then every 15 min',
    level: 'Branch',
  },
  {
    ref: 'S-46',
    name: 'Delivery zones: areas, charge, minimum, promise time',
    example:
      'Colombo 03 (near): Rs 150, min Rs 1,000, 25–35 min · Nugegoda (Nugegoda, Kirulapone): Rs 250, min Rs 1,500, 35–45 min · Rajagiriya: Rs 300, min Rs 2,000, 40–50 min · Kottawa: not served',
    level: 'Branch',
  },
  { ref: 'S-47', name: 'Rider change float', example: 'Rs 2,000', level: 'Branch' },
  {
    ref: 'S-48',
    name: 'Rider settlement difference allowed without a manager',
    example: 'Rs 200',
    level: 'Branch',
  },
  {
    ref: 'S-49',
    name: 'Orders per rider trip',
    example: '1 (batching is R1.x)',
    level: 'Fixed in R1',
  },
  {
    ref: 'S-50',
    name: 'Rider with carried-over cash can take new orders',
    example: 'no, until settled',
    level: 'Branch',
  },
  {
    ref: 'S-60',
    name: 'Commission rate',
    example: 'PickMe Food 22% · Uber Eats 25%',
    level: 'Tenant (per platform, dated)',
  },
  {
    ref: 'S-61',
    name: 'Commission base',
    example:
      'net sales after restaurant-funded discounts (alternatives: price-list value; amount the customer paid)',
    level: 'Tenant (per platform)',
  },
  { ref: 'S-62', name: 'Duplicate platform order ID window', example: '7 days', level: 'Tenant' },
  {
    ref: 'S-63',
    name: 'Platform price list rule',
    example:
      'PickMe Food: base price + 15% · Uber Eats: base price + 18%; rounded up to Rs 10 (each price can be set by hand; an item can be left off a platform)',
    level: 'Tenant (per platform)',
  },
  {
    ref: 'S-80',
    name: 'Business day cut-off',
    example: '04:00 (sales after midnight belong to the previous business day)',
    level: 'Branch',
  },
  {
    ref: 'S-81',
    name: 'Day close reminder',
    example: '23:30 on the POS manager screen',
    level: 'Branch',
  },
  {
    ref: 'S-82',
    name: 'Day close blockers that a manager may carry over',
    example: 'rider cash (DEC-081); unpaid pay-later orders; uncollected paid pickups',
    level: 'Fixed',
  },
  {
    ref: 'S-83',
    name: 'Price change effective time',
    example: 'now, or a chosen date and time',
    level: 'Per change',
  },
];
