const mongoose = require("mongoose");

const personnelSchema = new mongoose.Schema({
  name: String,
  profileNumber: String,
  verificationCode: String,
  memberNumber: String,
});

const corporateBiz = new mongoose.Schema(
  {
    businessName: String,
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
        "CAC",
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

corporateBiz.index(
  { user: 1, purpose: 1 },
  {
    unique: true,
    partialFilterExpression: {
      purpose: "upgrade",
      user: { $exists: true },
    },
  },
);

const CorporateBiz = mongoose.model("CorporateBiz", corporateBiz);

module.exports = CorporateBiz;
