const express = require("express");
const router = express.Router();
const {
  addCooperative,
  getCorporateBusinesses,
  updateCorporateBusiness,
  updateBusinessName,
  notifyMissingCooperativeNames,
} = require("../controllers/corporate-business");
const { protect, authorize } = require("../middlewares/auth");
const advancedResults = require("../middlewares/advancedResults");
const CorporateBiz = require("../models/CorporateBiz");

router.post("/", protect, authorize("user"), addCooperative);

router.get(
  "/",
  protect,
  // authorize("admin"),
  advancedResults(CorporateBiz),
  getCorporateBusinesses,
);
router.patch("/:id/name", protect, authorize("user"), updateBusinessName);
router.put("/:id", protect, updateCorporateBusiness);
router.post("/missing-business-name-report", notifyMissingCooperativeNames);

module.exports = router;
