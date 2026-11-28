const mongoose = require("mongoose");

const personnelSchema = new mongoose.Schema({
  name: String,
  profileNumber: String,
  verificationCode: String,
  memberNumber: String,
});

const corporateBiz = new mongoose.Schema(
  {
    businessName: { type: String, required: true },
    accountNumber: String,
    accountName: String,
    bankName: String,
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    status: {
      type: String,
      enum: ["unverified", "verified", "declined", "pending"],
      default: "unverified",
    },
    purpose: {
      type: String,
      enum: ["upgrade", "additional"],
      default: "upgrade",
    },
    cooperativeType: {
      type: String,
      enum: [
        "smedan",
        "business",
        "cooperative-owner",
        "cooperative-member",
        "solo-cooperative",
      ],
    },
    corporativeName: String,
    certificateNumber: String,
    profileNumber: String,
    verificationCode: String,
    memberNumber: String,
    directorDetails: personnelSchema,
    secretaryDetails: personnelSchema,
    treasurerDetails: personnelSchema,
  },
  { timestamps: true },
);

const CorporateBiz = mongoose.model("CorporateBiz", corporateBiz);

module.exports = CorporateBiz;
