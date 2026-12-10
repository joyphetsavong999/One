const path = require("path");
const nodeExternals = require("webpack-node-externals");

// node_modules ຢູ່ root ຂອງ workspace — ໃຫ້ເປັນ external ທັງໝົດ (ບໍ່ bundle prisma/pg).
// bundle ແຕ່ໂຄດຂອງ api + packages/domain (ຜ່ານ alias @one/domain).
module.exports = (options) => ({
  ...options,
  externals: [
    nodeExternals({ modulesDir: path.resolve(__dirname, "../node_modules") }),
    nodeExternals({ modulesDir: path.resolve(__dirname, "node_modules") }),
  ],
});
