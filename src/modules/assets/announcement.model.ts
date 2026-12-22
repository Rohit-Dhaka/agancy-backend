import { Schema, model } from "mongoose";

const schema = new Schema(
  {
    text: { type: String, required: true, trim: true, maxlength: 200 },
    linkText: { type: String, trim: true, maxlength: 40 },
    linkUrl: { type: String, trim: true, maxlength: 500 },
    openInNewTab: { type: Boolean, default: false },
    isActive: { type: Boolean, default: false },
    dismissible: { type: Boolean, default: true },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    bgColor: { type: String, trim: true },
    textColor: { type: String, trim: true },
  },
  { timestamps: true }
);

// singleton: collection me hamesha 1 hi document
export const Announcement = model("Announcement", schema);
