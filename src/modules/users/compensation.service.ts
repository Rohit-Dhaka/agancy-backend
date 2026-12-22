import type { Request } from "express";
import { Types } from "mongoose";
import { NotFoundError } from "../../utils/app-error";
import { encrypt } from "../../utils/encrypt";
import { logAudit } from "../audit-logs/audit-logs.service";
import { Compensation, type ICompensation, type ICompensationLine } from "./compensation.model";
import { User } from "./users.model";
import type { UpsertCompensationInput } from "./users.validation";

export type CompensationDto = {
  userId: string;
  monthlySalary: number;
  allowances: ICompensationLine[];
  deductions: ICompensationLine[];
  // Salary + allowances
  grossMonthly: number;
  // Gross - default deductions (before attendance based cuts)
  netMonthly: number;
  bankName?: string;
  accountHolderName?: string;
  // Only the last 4 digits are ever shown
  accountNumberMasked?: string;
  ifsc?: string;
  upiId?: string;
  updatedAt: Date;
};

const round2 = (value: number) => Math.round(value * 100) / 100;
const sum = (lines: ICompensationLine[]) => lines.reduce((total, line) => total + line.amount, 0);

function toDto(comp: ICompensation): CompensationDto {
  const gross = round2(comp.monthlySalary + sum(comp.allowances));
  return {
    userId: comp.user.toString(),
    monthlySalary: comp.monthlySalary,
    allowances: comp.allowances.map((line) => ({ name: line.name, amount: line.amount })),
    deductions: comp.deductions.map((line) => ({ name: line.name, amount: line.amount })),
    grossMonthly: gross,
    netMonthly: round2(gross - sum(comp.deductions)),
    bankName: comp.bankName,
    accountHolderName: comp.accountHolderName,
    accountNumberMasked: comp.accountLast4 ? `XXXXXX${comp.accountLast4}` : undefined,
    ifsc: comp.ifsc,
    upiId: comp.upiId,
    updatedAt: comp.updatedAt,
  };
}

// For the audit log: the full account number is never included
function snapshot(comp: ICompensation) {
  return {
    monthlySalary: comp.monthlySalary,
    allowances: comp.allowances.map((line) => ({ name: line.name, amount: line.amount })),
    deductions: comp.deductions.map((line) => ({ name: line.name, amount: line.amount })),
    bankName: comp.bankName ?? "",
    accountHolderName: comp.accountHolderName ?? "",
    accountLast4: comp.accountLast4 ?? "",
    ifsc: comp.ifsc ?? "",
    upiId: comp.upiId ?? "",
  };
}

async function findUserName(userId: string): Promise<string> {
  const user = await User.findOne({ _id: userId, isDeleted: false }).select("name").lean();
  if (!user) throw new NotFoundError("User not found");
  return user.name;
}

export async function getCompensation(
  req: Request,
  actor: Express.AuthUser,
  userId: string
): Promise<CompensationDto | null> {
  const name = await findUserName(userId);
  const comp = await Compensation.findOne({ user: userId, isDeleted: false }).lean();

  // Every time someone opens salary details, it is recorded
  await logAudit({ req, actor, action: "view", module: "payroll", entityId: userId, entityLabel: name });

  return comp ? toDto(comp) : null;
}

export async function upsertCompensation(
  req: Request,
  actor: Express.AuthUser,
  userId: string,
  input: UpsertCompensationInput
): Promise<CompensationDto> {
  const name = await findUserName(userId);

  const existing = await Compensation.findOne({ user: userId, isDeleted: false });
  const before = existing ? snapshot(existing) : undefined;

  const comp =
    existing ??
    new Compensation({
      user: new Types.ObjectId(userId),
      monthlySalary: input.monthlySalary,
      createdBy: new Types.ObjectId(actor.id),
    });

  comp.monthlySalary = input.monthlySalary;
  comp.allowances = input.allowances;
  comp.deductions = input.deductions;
  comp.updatedBy = new Types.ObjectId(actor.id);

  for (const key of ["bankName", "accountHolderName", "ifsc", "upiId"] as const) {
    const value = input[key];
    if (value !== undefined) comp[key] = value === "" ? undefined : value;
  }

  if (input.accountNumber !== undefined) {
    if (input.accountNumber === "") {
      comp.accountNumberEnc = undefined;
      comp.accountLast4 = undefined;
    } else {
      comp.accountNumberEnc = encrypt(input.accountNumber);
      comp.accountLast4 = input.accountNumber.slice(-4);
    }
  }

  await comp.save();

  await logAudit({
    req,
    actor,
    action: existing ? "update" : "create",
    module: "payroll",
    entityId: userId,
    entityLabel: name,
    before,
    after: snapshot(comp),
  });

  return toDto(comp);
}