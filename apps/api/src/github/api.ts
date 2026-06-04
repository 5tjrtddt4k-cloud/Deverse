// Port of apps/github/github_api.py — GitHub REST as the connected user.

const BASE_URL = "https://api.github.com";

export interface GitHubRepo {
  id: number;
  full_name: string;
  html_url: string;
  permissions?: { push?: boolean };
  [k: string]: unknown;
}

export class GitHubAPI {
  private headers: Record<string, string>;

  constructor(private token: string) {
    this.headers = {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github.v3+json",
      "X-GitHub-Api-Version": "2022-11-28",
    };
  }

  /** Repos the user can push to. */
  async getUserRepos(sort = "updated", perPage = 100): Promise<GitHubRepo[]> {
    const params = new URLSearchParams({
      visibility: "all",
      affiliation: "owner,collaborator,organization_member",
      sort,
      per_page: String(perPage),
    });
    const res = await fetch(`${BASE_URL}/user/repos?${params}`, {
      headers: this.headers,
    });
    if (!res.ok) return [];
    const repos = (await res.json()) as GitHubRepo[];
    return repos.filter((r) => r.permissions?.push);
  }

  async createRepo(
    name: string,
    isPrivate = true,
    description = "",
  ): Promise<GitHubRepo | null> {
    const res = await fetch(`${BASE_URL}/user/repos`, {
      method: "POST",
      headers: { ...this.headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        private: isPrivate,
        description,
        auto_init: false,
      }),
    });
    if (res.status === 201) return (await res.json()) as GitHubRepo;
    return null;
  }

  async getRepo(owner: string, repo: string): Promise<GitHubRepo | null> {
    const res = await fetch(`${BASE_URL}/repos/${owner}/${repo}`, {
      headers: this.headers,
    });
    if (res.status === 200) return (await res.json()) as GitHubRepo;
    return null;
  }

  /** Empty repos return 409 when listing commits. */
  async isRepoEmpty(owner: string, repo: string): Promise<boolean> {
    const res = await fetch(
      `${BASE_URL}/repos/${owner}/${repo}/commits?per_page=1`,
      { headers: this.headers },
    );
    return res.status === 409;
  }

  async revokeToken(clientId: string, clientSecret: string): Promise<boolean> {
    const auth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const res = await fetch(`${BASE_URL}/applications/${clientId}/grant`, {
      method: "DELETE",
      headers: {
        Authorization: `Basic ${auth}`,
        Accept: "application/vnd.github.v3+json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ access_token: this.token }),
    });
    return res.status === 204;
  }
}
