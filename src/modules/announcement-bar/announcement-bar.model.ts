import { Schema, model, type HydratedDocument, type Types } from "mongoose";

// There is only one bar. It is stored as a single record with the key "main".
export interface IAnnouncementBar {
  key: "main";
  text: string;
  linkUrl?: string;
  linkLabel?: string;
  backgroundColor: string;
  textColor: string;
  isActive: boolean;
  // The visitor can close the bar (the site remembers it)
  dismissible: boolean;
  // Goes up on every change, so a bar that a visitor closed comes back when the message changes
  version: number;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type AnnouncementBarDocument = HydratedDocument<IAnnouncementBar>;

const HEX = /^#[0-9a-f]{6}$/;

const announcementBarSchema = new Schema<IAnnouncementBar>(
  {
    key: { type: String, enum: ["main"], default: "main", required: true },
    text: { type: String, trim: true, maxlength: 200, default: "" },
    linkUrl: { type: String, trim: true, maxlength: 300 },
    linkLabel: { type: String, trim: true, maxlength: 40 },
    backgroundColor: { type: String, required: true, default: "#7c3aed", match: HEX },
    textColor: { type: String, required: true, default: "#ffffff", match: HEX },
    isActive: { type: Boolean, default: false },
    dismissible: { type: Boolean, default: true },
    version: { type: Number, default: 0, min: 0 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

announcementBarSchema.index({ key: 1 }, { unique: true });

export const AnnouncementBar = model<IAnnouncementBar>("AnnouncementBar", announcementBarSchema);