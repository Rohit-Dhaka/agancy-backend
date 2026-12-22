import { Schema, model } from "mongoose";

const schema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 }, // "Diwali 2026"
    logo: { type: String, required: true }, // desktop logo (path)
    logoIcon: { type: String }, // mobile icon (path)
    alt: { type: String, trim: true, maxlength: 120 },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    startDate: { type: Date },
    endDate: { type: Date },
    repeatYearly: { type: Boolean, default: false },
    priority: { type: Number, default: 0 }, // bada number = pehle
  },
  { timestamps: true }
);

schema.index({ isDefault: 1 });
schema.index({ isActive: 1, startDate: 1, endDate: 1 });

export const Logo = model("Logo", schema);
