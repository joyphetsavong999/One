// ຂໍ້ຄວາມ UI ພາສາລາວ — ຮວມໄວ້ບ່ອນດຽວ ເຜື່ອເພີ່ມພາສາອື่นໃນອະນາຄົດ
export const t = {
  // ທົ່ວໄປ
  appName: "ຮ້ານຂາຍເຫຼັກ",
  save: "ບັນທຶກ",
  cancel: "ຍົກເລີກ",
  delete: "ລຶບ",
  edit: "ແກ້ໄຂ",
  add: "ເພີ່ມ",
  search: "ຄົ້ນຫາ",
  confirm: "ຢືນຢັນ",
  close: "ປິດ",
  loading: "ກຳລັງໂຫຼດ...",
  noData: "ບໍ່ມີຂໍ້ມູນ",
  actions: "ຈັດການ",
  total: "ລວມ",
  date: "ວັນທີ",
  note: "ໝາຍເຫດ",
  status: "ສະຖານະ",
  all: "ທັງໝົດ",
  print: "ພິມ",
  back: "ກັບຄືນ",
  saveSuccess: "ບັນທຶກສຳເລັດ",
  saveError: "ບັນທຶກບໍ່ສຳເລັດ",
  deleteConfirm: "ຢືນຢັນການລຶບ?",
  required: "ກະລຸນາປ້ອນຂໍ້ມູນ",

  // Login
  login: "ເຂົ້າສູ່ລະບົບ",
  logout: "ອອກຈາກລະບົບ",
  username: "ຊື່ຜູ້ໃຊ້",
  password: "ລະຫັດຜ່ານ",
  loginError: "ຊື່ຜູ້ໃຊ້ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ",
  loginTitle: "ລະບົບຂາຍ + ສະຕັອກ",

  // ເມນູ
  menu: {
    dashboard: "ພາບລວມ",
    pos: "ໜ້າຂາຍ",
    products: "ສິນຄ້າ",
    stock: "ສະຕັອກ",
    purchases: "ຮັບເຄື່ອງເຂົ້າ",
    sales: "ປະຫວັດການຂາຍ",
    quotes: "ໃບສະເໜີລາຄາ",
    debtors: "ລູກໜີ້",
    customers: "ລູກຄ້າ",
    suppliers: "ຜູ້ສະໜອງ",
    expenses: "ຄ່າໃຊ້ຈ່າຍ",
    reports: "ລາຍງານ",
    settings: "ຕັ້ງຄ່າ",
    users: "ຜູ້ໃຊ້ງານ",
  },

  // ລະດັບລາຄາ
  tier: {
    label: "ລະດັບລາຄາ",
    RETAIL: "ຂາຍຍ່ອຍ",
    WHOLESALE_CASH: "ສົ່ງເງິນສົດ",
    WHOLESALE_CREDIT: "ສົ່ງເຄດິດ",
    PROJECT: "ໂຄງການ",
  },

  // ສິນຄ້າ
  product: {
    title: "ສິນຄ້າ",
    sku: "ລະຫັດສິນຄ້າ",
    barcode: "ບາໂຄດ",
    name: "ຊື່ສິນຄ້າ",
    category: "ໝວດສິນຄ້າ",
    baseUnit: "ຫົວໜ່ວຍຖານ",
    weightPerUnit: "ນ້ຳໜັກ/ຫົວໜ່ວຍ (ກກ.)",
    costPrice: "ຕົ້ນທຶນ",
    sellPrice: "ລາຄາຂາຍ",
    stockQty: "ສະຕັອກ",
    minStock: "ຈຸດສັ່ງຊື້",
    units: "ຫົວໜ່ວຍຂາຍ",
    unitFactor: "ອັດຕາແປງ",
    addUnit: "ເພີ່ມຫົວໜ່ວຍຂາຍ",
    active: "ເປີດໃຊ້",
  },

  // ຫົວໜ່ວຍ/ໝວດ
  unit: { title: "ຫົວໜ່ວຍ", name: "ຊື່ຫົວໜ່ວຍ" },
  category: { title: "ໝວດສິນຄ້າ", name: "ຊື່ໝວດ" },

  // ລູກຄ້າ/ຜູ້ສະໜອງ
  customer: {
    title: "ລູກຄ້າ",
    name: "ຊື່ລູກຄ້າ",
    phone: "ເບີໂທ",
    address: "ທີ່ຢູ່",
    taxId: "ເລກຜູ້ເສຍພາສີ",
    creditLimit: "ວົງເງິນເຄຣດິດ",
    walkIn: "ລູກຄ້າທົ່ວໄປ",
  },
  supplier: {
    title: "ຜູ້ສະໜອງ",
    name: "ຊື່ຜູ້ສະໜອງ",
    phone: "ເບີໂທ",
    address: "ທີ່ຢູ່",
  },

  // ຜູ້ໃຊ້
  user: {
    title: "ຜູ້ໃຊ້ງານ",
    name: "ຊື່",
    role: "ສິດການໃຊ້ງານ",
    roleOwner: "ເຈົ້າຂອງຮ້ານ",
    roleAdmin: "ຜູ້ຈັດການ",
    roleStaff: "ພະນັກງານຂາຍ",
    newPassword: "ລະຫັດຜ່ານໃໝ່",
    active: "ເປີດໃຊ້ງານ",
  },

  // ຊື້ເຂົ້າ
  purchase: {
    title: "ຮັບເຄື່ອງເຂົ້າ",
    code: "ເລກທີໃບຮັບ",
    supplier: "ຜູ້ສະໜອງ",
    addItem: "ເພີ່ມລາຍການ",
    qty: "ຈຳນວນ",
    unitCost: "ຕົ້ນທຶນ/ຫົວໜ່ວຍ",
    totalCost: "ຕົ້ນທຶນລວມ",
    receive: "ຮັບເຂົ້າສະຕັອກ",
    received: "ຮັບແລ້ວ",
    draft: "ຮ່າງ",
    cancelled: "ຍົກເລີກ",
  },

  // ຂາຍ
  sale: {
    title: "ການຂາຍ",
    code: "ເລກທີບິນ",
    cart: "ກະຕ່າ",
    qty: "ຈຳນວນ",
    unitPrice: "ລາຄາ/ຫົວໜ່ວຍ",
    subtotal: "ຮວມຍ່ອຍ",
    discount: "ສ່ວນຫຼຸດ",
    grandTotal: "ຍອດລວມ",
    pay: "ຊຳລະເງິນ",
    payment: "ການຊຳລະ",
    cash: "ເງິນສົດ",
    transfer: "ເງິນໂອນ",
    credit: "ຕິດໜີ້",
    received: "ຮັບເງິນ",
    change: "ເງິນທອນ",
    customer: "ລູກຄ້າ",
    seller: "ຜູ້ຂາຍ",
    cancelBill: "ຍົກເລີກບິນ",
    empty: "ຍັງບໍ່ມີສິນຄ້າໃນກະຕ່າ",
    scanOrSearch: "ຄົ້ນຫາສິນຄ້າ / ສະແກນບາໂຄດ",
    shippingInfo: "ຂໍ້ມູນຈັດສົ່ງ",
    paid: "ຈ່າຍແລ້ວ",
    partial: "ຈ່າຍບາງສ່ວນ",
    unpaid: "ຍັງບໍ່ຈ່າຍ",
    completed: "ສຳເລັດ",
    cancelled: "ຍົກເລີກ",
  },

  // ສະຕັອກ
  stock: {
    title: "ສະຕັອກ",
    lowStock: "ສິນຄ້າໃກ້ໝົດ",
    stockCard: "ບັດສະຕັອກ",
    adjust: "ປັບປຸງສະຕັອກ",
    actualQty: "ຈຳນວນນັບຈິງ",
    diff: "ຜົນຕ່າງ",
    balance: "ຄົງເຫຼືອ",
    movementIn: "ຮັບເຂົ້າ",
    movementOut: "ຂາຍອອກ",
    movementAdjust: "ປັບປຸງ",
    movementReturn: "ຮັບຄືນ",
  },

  // ຮັບຄືນສິນຄ້າ
  saleReturn: {
    title: "ຮັບຄືນສິນຄ້າ",
    returnQty: "ຈຳນວນຄືນ",
    returned: "ຄືນແລ້ວ",
    refund: "ເງິນຄືນລູກຄ້າ",
    nothing: "ບໍ່ມີລາຍການໃຫ້ຄືນ",
  },

  // ໃບສະເໜີລາຄາ
  quote: {
    title: "ໃບສະເໜີລາຄາ",
    code: "ເລກທີ",
    open: "ລໍຖ້າ",
    accepted: "ຂາຍແລ້ວ",
    cancelled: "ຍົກເລີກ",
    toSale: "ເປີດໃນໜ້າຂາຍ",
  },

  // ຄ່າໃຊ້ຈ່າຍ
  expense: {
    title: "ຄ່າໃຊ້ຈ່າຍ",
    category: "ປະເພດ",
    amount: "ຈຳນວນເງິນ (ກີບ)",
    categories: ["ຄ່າຂົນສົ່ງ", "ຄ່າແຮງງານ", "ຄ່າໄຟ/ນ້ຳ", "ຄ່າເຊົ່າ", "ອື່ນໆ"],
    netProfit: "ກຳໄລສຸດທິ",
    totalExpense: "ຄ່າໃຊ້ຈ່າຍລວມ",
  },

  // ລູກໜີ້
  debtor: {
    title: "ລູກໜີ້",
    outstanding: "ຍອດຄ້າງຊຳລະ",
    receivePayment: "ຮັບຊຳລະ",
    history: "ປະຫວັດຊຳລະ",
    oldestDays: "ຄ້າງນານສຸດ (ວັນ)",
    aging: "ອາຍຸໜີ້",
  },

  // ລາຍງານ
  report: {
    title: "ລາຍງານ",
    salesDaily: "ຍອດຂາຍລາຍວັນ",
    salesMonthly: "ຍອດຂາຍລາຍເດືອນ",
    topProducts: "ສິນຄ້າຂາຍດີ",
    profit: "ກຳໄລຂັ້ນຕົ້ນ",
    exportCsv: "Export CSV",
    from: "ຈາກວັນທີ",
    to: "ຮອດວັນທີ",
  },

  // Dashboard
  dashboard: {
    todaySales: "ຍອດຂາຍມື້ນີ້",
    todayProfit: "ກຳໄລມື້ນີ້",
    billCount: "ຈຳນວນບິນ",
    lowStockCount: "ສິນຄ້າໃກ້ໝົດ",
    totalDebt: "ລູກໜີ້ຄ້າງຊຳລະ",
    recentSales: "ບິນຫຼ້າສຸດ",
  },

  // ຕັ້ງຄ່າ
  setting: {
    title: "ຕັ້ງຄ່າ",
    shopName: "ຊື່ຮ້ານ",
    shopAddress: "ທີ່ຢູ່ຮ້ານ",
    shopPhone: "ເບີໂທຮ້ານ",
    rateThb: "ເຣດເງິນບາດ (1 THB = ? LAK)",
    rateUsd: "ເຣດໂດລາ (1 USD = ? LAK)",
    bankInfo: "ບັນຊີທະນາຄານ (ພິມທ້າຍບິນ)",
    docRemark: "ໝາຍເຫດທ້າຍບິນ (ເງື່ອນໄຂຮັບປ່ຽນ/ຄືນສິນຄ້າ)",
  },

  // ເອກະສານພິມ
  doc: {
    invoice: "ບິນຂາຍ",
    delivery: "ໃບສົ່ງເຄື່ອງ",
    quote: "ໃບສະເໜີລາຄາ",
    receipt: "ໃບບິນຫຍໍ້ 80mm",
    docNo: "ເລກທີ",
    buyer: "ພາກສ່ວນຊື້",
    address: "ທີ່ຢູ່",
    phone: "ໂທລະສັບ",
    transport: "ລະບົບຂົນສົ່ງ",
    vehicle: "ທະບຽນລົດ",
    time: "ເວລາ",
    seller: "ຝ່າຍຂາຍ",
    preparer: "ຜູ້ຈັດທຳ",
    no: "ລ/ດ",
    product: "ສິນຄ້າ",
    unit: "ຫົວໜ່ວຍ",
    qty: "ຈຳນວນ",
    weightPerUnit: "ນ້ຳໜັກ/ຫົວໜ່ວຍ (ກກ.)",
    weightTotal: "ນ້ຳໜັກລວມ (ກກ.)",
    unitPrice: "ລາຄາ/ຫົວໜ່ວຍ",
    amount: "ມູນຄ່າ (ກີບ)",
    grandTotal: "ລວມ",
    discount: "ສ່ວນຫຼຸດ",
    netTotal: "ຍອດເຫຼືອ",
    paid: "ຈ່າຍແລ້ວ",
    outstanding: "ຍອດຄ້າງຊຳລະ",
    paymentTerms: "ເງື່ອນໄຂການຊຳລະ",
    termCash: "ເງິນສົດ",
    termCredit: "ຕິດໜີ້",
    bankAccounts: "ຊື່ບັນຊີ",
    signPayer: "ຜູ້ຊຳລະເງິນ",
    signCashier: "ຜູ້ຮັບເງິນ",
    signDeliverer: "ຜູ້ສົ່ງສິນຄ້າ",
    signReceiver: "ຜູ້ຮັບສິນຄ້າ",
    signApprover: "ຜູ້ອະນຸມັດປ່ອຍສິນຄ້າ",
    signWarehouse: "ນາຍສາງ",
    signChecker: "ຜູ້ກວດມີນ/ຂະໜາດ",
  },
} as const;
