// Require express and the User model
const asyncHandler = require("../middlewares/async");
const ErrorResponse = require("../utils/errorResponse");
const { sendEmail } = require("../utils/sendEmail");
const CorporateBiz = require("../models/CorporateBiz.js");
const User = require("../models/User.js");
const PDFDocument = require("pdfkit");

// POST /api/corporate-biz/add
exports.addCooperative = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.user.id);

  const cooperative = await CorporateBiz.create({
    ...req.body,
    user: user._id,
    purpose: "additional",
    status: "verified",
  });

  user.cooperatives.push(cooperative._id);
  await user.save();

  res.status(201).json({ success: true, data: cooperative });
});

exports.getCorporateBusinesses = asyncHandler(async (req, res, next) => {
  res.status(200).json(res.advancedResults);
});

exports.updateBusinessName = asyncHandler(async (req, res, next) => {
  const { id } = req.user;

  const businessName =
    typeof req.body.businessName === "string"
      ? req.body.businessName.trim()
      : "";

  if (!businessName) {
    return next(new ErrorResponse("A business name is required", 400));
  }

  const user = await User.findById(id);

  if (!user) {
    return next(new ErrorResponse("User not found", 404));
  }

  if (user.tier !== "merchant") {
    return next(
      new ErrorResponse(
        "Only merchant accounts can update business names",
        403,
      ),
    );
  }

  // Find the user's existing CorporateBiz document.
  let corporateBiz = user.corporateBiz
    ? await CorporateBiz.findById(user.corporateBiz)
    : null;

  if (!corporateBiz) {
    corporateBiz = await CorporateBiz.findOne({
      user: user._id,
      purpose: "upgrade",
    });
  }

  // CASE 1: Existing CorporateBiz document.
  if (corporateBiz) {
    if (corporateBiz.businessName?.trim()) {
      return next(new ErrorResponse("Business name has already been set", 400));
    }

    corporateBiz.businessName = businessName;

    await corporateBiz.save();

    // Repair the user reference if it was missing.
    if (!user.corporateBiz) {
      user.corporateBiz = corporateBiz._id;
      await user.save();
    }

    return res.status(200).json({
      success: true,
      message: "Business name updated successfully",
      data: corporateBiz,
    });
  }

  // CASE 2: CAC-verified merchant without CorporateBiz.
  if (user.cacVerified) {
    corporateBiz = await CorporateBiz.create({
      user: user._id,
      businessName,
      cooperativeType: "CAC",
      purpose: "upgrade",
    });

    user.corporateBiz = corporateBiz._id;
    await user.save();

    return res.status(201).json({
      success: true,
      message:
        "Business name saved and corporate business profile created successfully",
      data: corporateBiz,
    });
  }

  // CASE 3: No CorporateBiz and no CAC verification.
  return next(
    new ErrorResponse(
      "No eligible corporate business profile was found for this account",
      400,
    ),
  );
});

exports.notifyMissingCooperativeNames = asyncHandler(async (req, res, next) => {
  const format = String(req.query.format || "csv").toLowerCase();
  if (!["csv", "pdf"].includes(format)) {
    return next(new ErrorResponse("Format must be csv or pdf", 400));
  }

  const cooperatives = await CorporateBiz.find({
    $or: [
      { businessName: { $exists: false } },
      { businessName: null },
      { businessName: /^\s*$/ },
    ],
  })
    .populate({ path: "user", select: "fullName email" })
    .lean();

  const reportRows = [];
  for (const cooperative of cooperatives) {
    const user = cooperative.user;
    let notificationStatus = "skipped: no associated user email";

    if (user && user.email) {
      try {
        await sendEmail({
          to: user.email,
          subject: "Please update your cooperative name",
          template: "notification",
          context: {
            name: user.fullName || "there",
            message:
              "Your cooperative profile is missing a name. Please sign in and add your cooperative name to keep your profile up to date.",
          },
        });
        notificationStatus = "sent";
      } catch (error) {
        notificationStatus = "failed";
        console.error("Failed to notify cooperative owner:", {
          cooperativeId: cooperative._id.toString(),
          email: user.email,
          error: error.message,
        });
      }
    }

    reportRows.push({
      cooperativeId: cooperative._id.toString(),
      userName: user?.fullName || "",
      userEmail: user?.email || "",
      notificationStatus,
    });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = `cooperatives-missing-business-name-${timestamp}.${format}`;
  res.attachment(filename);

  if (format === "csv") {
    const escapeCsv = (value) => {
      const text = String(value ?? "");
      const safeText = /^[=+\-@]/.test(text) ? `'${text}` : text;
      return `"${safeText.replace(/"/g, '""')}"`;
    };
    const rows = [
      ["Cooperative ID", "User name", "User email", "Notification status"],
      ...reportRows.map((row) => [
        row.cooperativeId,
        row.userName,
        row.userEmail,
        row.notificationStatus,
      ]),
    ];

    return res
      .type("text/csv")
      .send(rows.map((row) => row.map(escapeCsv).join(",")).join("\r\n"));
  }

  const document = new PDFDocument({ margin: 40 });
  document.pipe(res);
  document.fontSize(16).text("Cooperatives Missing a Business Name");
  document.moveDown();
  document.fontSize(10).text(`Total cooperatives: ${reportRows.length}`);
  document.moveDown();

  reportRows.forEach((row, index) => {
    document
      .fontSize(9)
      .text(
        `${index + 1}. Cooperative: ${row.cooperativeId} | User: ${row.userName || "N/A"} | Email: ${row.userEmail || "N/A"} | Notification: ${row.notificationStatus}`,
      );
    document.moveDown(0.5);
  });

  document.end();
});

exports.updateCorporateBusiness = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const { action } = req.body;

  if (!action) {
    return next(new ErrorResponse("Action is required", 400));
  }

  // Find corporate business form
  const corporateBusiness = await CorporateBiz.findById(id);
  if (!corporateBusiness) {
    return next(new ErrorResponse("Corporate business form not found", 404));
  }

  // Handle approval or decline
  if (action === "approve") {
    corporateBusiness.status = "verified";

    // Generate unique 7-digit merchant code
    let uniqueCode;
    let codeExists;
    do {
      uniqueCode = Math.floor(1000000 + Math.random() * 9000000);
      codeExists = await User.exists({ merchantVerificationCode: uniqueCode });
    } while (codeExists);

    // Persist changes to user (ensure it saves correctly)
    const updatedUser = await User.findByIdAndUpdate(
      corporateBusiness.user, // make sure `userId` exists in CorporateBiz schema
      {
        $set: {
          merchantVerificationCode: uniqueCode,
          tier: "merchant",
          isKYC: "verified",
        },
      },
      { new: true, runValidators: true },
    );

    if (!updatedUser) {
      return next(new ErrorResponse("Associated user not found", 404));
    }

    await corporateBusiness.save();
  } else if (action === "decline") {
    corporateBusiness.status = "declined";
    await corporateBusiness.save();
  } else {
    return next(new ErrorResponse("Invalid action", 400));
  }

  // Notify user
  const user = await User.findById(
    corporateBusiness.userId || corporateBusiness.user,
  );
  if (!user) return next(new ErrorResponse("User not found!", 404));

  await sendEmail(
    user.email,
    `Corporate Business Form ${action === "approve" ? "Verified" : "Declined"}`,
    "notification",
    {
      name: user.fullName,
      message:
        action === "approve"
          ? "Your corporate business form has been approved."
          : "Your corporate business form has been declined.",
    },
  );

  return res.status(200).json({
    success: true,
    message: `Form ${action}d successfully`,
    corporateBusiness,
  });
});
