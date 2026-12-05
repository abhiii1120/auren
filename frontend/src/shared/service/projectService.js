import { httpClient } from "./httpClient";

export const projectService = {
  async list() {
    const response = await httpClient.get("/api/projects");
    return response.data?.projects ?? response.projects;
  },

  async create(title) {
    const payload = typeof title === "string" ? { title } : title;
    const response = await httpClient.post("/api/projects", payload);
    return response.data?.project ?? response.project;
  },

  async launch(projectId) {
    const response = await httpClient.post(`/api/projects/${projectId}/launch`);
    return response.data?.project ?? response.project;
  },

  async rename(projectId, title) {
    const response = await httpClient.patch(`/api/projects/${projectId}`, {
      title,
    });
    return response.data?.project ?? response.project;
  },

  async remove(projectId) {
    const response = await httpClient.delete(`/api/projects/${projectId}`);
    return response.data;
  },
};

export const projectsApi = projectService;

export default projectService;
