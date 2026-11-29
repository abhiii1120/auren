import mongoose, { type InferSchemaType } from "mongoose";

const projectSchema = new mongoose.Schema(
  {
    context: {
      type: String,
      default: "",
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
    },
  },
  {
    timestamps: true,
  },
);

export type Project = InferSchemaType<typeof projectSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const projectModel = mongoose.model<Project>("Project", projectSchema);
