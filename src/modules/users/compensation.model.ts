import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export interface ICompensationLine {
  name: string;
  amount: number;
}

export interface ICompensation {
  user: Types.ObjectId;
  // Amounts are in INR (rupees, max 2 decimals)
  monthlySalary: number;
  allowances: ICompensationLine[];
  // Default deductions such as PF or tax
  deductions: ICompensationLine[];
  bankName?: string;
  accountHolderName?: string;
  // The full account number is stored encrypted and never returned by the API
  accountNumberEnc?: string;
  accountLast4?: string;
  ifsc?: string;
  upiId?: string;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  isDeleted: boolean;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type CompensationDocument = HydratedDocument<ICompensation>;

const lineSchema = new Schema<ICompensationLine>(
  {
    name: { type: String, required: true, trim: true, maxlength: 50 },
    amount: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const compensationSchema = new Schema<ICompensation>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    monthlySalary: { type: Number, required: true, min: 0 },
    allowances: { type: [lineSchema], default: [] },
    deductions: { type: [lineSchema], default: [] },
    bankName: { type: String, trim: true, maxlength: 80 },
    accountHolderName: { type: String, trim: true, maxlength: 80 },
    accountNumberEnc: { type: String, select: false },
    accountLast4: { type: String, maxlength: 4 },
    ifsc: { type: String, trim: true, uppercase: true, maxlength: 11 },
    upiId: { type: String, trim: true, maxlength: 80 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
  },
  { timestamps: true }
);

// One salary record per user
compensationSchema.index({ user: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });

export const Compensation = model<ICompensation>("Compensation", compensationSchema);


