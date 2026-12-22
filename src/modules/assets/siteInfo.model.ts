import { Schema, model } from "mongoose";

const schema = new Schema(
  {
    siteName: { type: String, required: true, trim: true, maxlength: 80 },
    tagline: { type: String, trim: true, maxlength: 200 },
    favicon: { type: String },
    email: { type: String, trim: true, lowercase: true },
    phone: { type: String, trim: true },
    address: { type: String, trim: true, maxlength: 300 },
    social: {
      facebook: String,
      instagram: String,
      linkedin: String,
      x: String,
      youtube: String,
    },
    seoTitle: { type: String, trim: true, maxlength: 70 },
    seoDescription: { type: String, trim: true, maxlength: 170 },
  },
  { timestamps: true }
);

// singleton
export const SiteInfo = model("SiteInfo", schema);
