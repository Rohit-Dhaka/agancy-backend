import { z } from "zod";
import { EMPLOYMENT_TYPES, USER_STATUSES } from "./users.model";

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

const objectId = z.string().regex(OBJECT_ID, "Invalid id");
// "" means "clear this field"
const objectIdOrEmpty = z.string().refine((v) => v === "" || OBJECT_ID.test(v), "Invalid id");

const text = (max: number) => z.string().trim().max(max, `Maximum ${max} characters`);

const phone = z
  .string()
  .trim()
  .refine((v) => v === "" || /^[0-9+\-\s()]{7,20}$/.test(v), "Enter a valid phone number");

const date = z
  .string()
  .trim()
  .refine(
    (v) => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))),
    "Enter a valid date (YYYY-MM-DD)"
  );

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email"));

const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email");

const emergencyContact = z.object({
  name: text(80).optional(),
  phone: phone.optional(),
  relation: text(40).optional(),
});

export const userIdParamsSchema = z.object({ id: objectId });

export const createUserSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80, "Name is too long"),
  email,
  phone: phone.optional(),
  role: objectId,
  designation: text(80).optional(),
  department: text(80).optional(),
  employmentType: z.enum(EMPLOYMENT_TYPES).optional(),
  joiningDate: date.optional(),
  reportingManager: objectIdOrEmpty.optional(),
  workLocation: text(80).optional(),
  dateOfBirth: date.optional(),
  address: text(300).optional(),
  personalEmail: optionalEmail.optional(),
  emergencyContact: emergencyContact.optional(),
});

// Email cannot be changed after the account is created
export const updateUserSchema = createUserSchema
  .omit({ email: true })
  .partial()
  .extend({ lastWorkingDate: date.optional() })
  .refine((value) => Object.keys(value).length > 0, { message: "Nothing to update" });

export const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(80).optional(),
  role: objectId.optional(),
  status: z.enum(USER_STATUSES).optional(),
  sort: z.enum(["name", "-name", "createdAt", "-createdAt", "joiningDate", "-joiningDate"]).default("-createdAt"),
});

// Salary and bank details
const money = z
  .number()
  .min(0, "Cannot be negative")
  .max(100_000_000, "Amount is too large")
  .refine((v) => Math.round(v * 100) / 100 === v, "Maximum 2 decimal places");

const lineItem = z.object({
  name: z.string().trim().min(1, "Name is required").max(50, "Name is too long"),
  amount: money,
});

// Bank fields: left out = keep the current value, "" = clear it
export const upsertCompensationSchema = z.object({
  monthlySalary: money,
  allowances: z.array(lineItem).max(20).default([]),
  deductions: z.array(lineItem).max(20).default([]),
  bankName: text(80).optional(),
  accountHolderName: text(80).optional(),
  accountNumber: z
    .string()
    .trim()
    .refine((v) => v === "" || /^[0-9]{6,20}$/.test(v), "Enter a valid account number")
    .optional(),
  ifsc: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === "" || /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v), "Enter a valid IFSC code")
    .optional(),
  upiId: text(80).optional(),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type UpsertCompensationInput = z.infer<typeof upsertCompensationSchema>;