import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    displayName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
      minlength: 20,
      maxlength: 255,
    },
    role: {
      type: String,
      required: true,
      enum: ["admin", "doctor", "nurse", "family"],
    },
    status: {
      type: String,
      enum: ["active", "disabled"],
      default: "active",
      required: true,
    },
    tokenVersion: {
      type: Number,
      min: 0,
      validate: Number.isInteger,
      default: 0,
    },
  },
  {
    collection: "users",
    timestamps: true,
    strict: true,
    versionKey: false,
  },
);

userSchema.index({ email: 1 }, { unique: true, name: "users_email_unique" });
userSchema.index({ role: 1, status: 1 }, { name: "users_role_status" });

const User = mongoose.models.User || mongoose.model("User", userSchema);
export default User;
