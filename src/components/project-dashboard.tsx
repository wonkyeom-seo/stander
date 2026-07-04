"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  Copy,
  Ellipsis,
  FolderOpen,
  LogOut,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import type { AuthUser, ProjectSummary } from "@/lib/types";
import { formatTime } from "@/lib/timeline";
import { Logo } from "./logo";

interface Props {
  user: AuthUser;
  initialProjects: ProjectSummary[];
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
  }).format(new Date(value));
}

export function ProjectDashboard({ user, initialProjects }: Props) {
  const router = useRouter();
  const [projects, setProjects] = useState(initialProjects);
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("새 공연");
  const [peopleCount, setPeopleCount] = useState(32);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function createProject(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const response = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, peopleCount }),
    });
    const result = await response.json();
    setLoading(false);
    if (!response.ok) {
      setError(result.error);
      return;
    }
    router.push(`/projects/${result.project.id}`);
  }

  async function duplicateProject(id: string) {
    setMenuId(null);
    const response = await fetch(`/api/projects/${id}/duplicate`, {
      method: "POST",
    });
    const result = await response.json();
    if (response.ok) {
      setProjects((current) => [
        {
          id: result.project.id,
          title: result.project.title,
          peopleCount: result.project.people.length,
          sceneCount: result.project.scenes.length,
          durationMs: 10_000,
          updatedAt: result.project.updatedAt,
        },
        ...current,
      ]);
    }
  }

  async function deleteProject(id: string) {
    setMenuId(null);
    if (!window.confirm("이 프로젝트와 버전 기록을 모두 삭제할까요?")) return;
    const response = await fetch(`/api/projects/${id}`, { method: "DELETE" });
    if (response.ok) {
      setProjects((current) => current.filter((project) => project.id !== id));
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <Logo />
        <div className="header-actions">
          <span className="user-chip">{user.username}</span>
          <button className="icon-button" onClick={logout} title="로그아웃">
            <LogOut size={19} />
          </button>
        </div>
      </header>
      <main className="dashboard">
        <div className="dashboard-head">
          <div>
            <p className="eyebrow">Your projects</p>
            <h1>공연 대형</h1>
          </div>
          <button
            className="button primary"
            onClick={() => setCreateOpen(true)}
            data-testid="create-project"
          >
            <Plus size={18} />
            새 프로젝트
          </button>
        </div>
        {projects.length ? (
          <div className="project-grid">
            {projects.map((project) => (
              <article className="project-card" key={project.id}>
                <a href={`/projects/${project.id}`} aria-label={`${project.title} 열기`}>
                  <div className="project-preview" aria-hidden="true">
                    {Array.from({ length: Math.min(18, project.peopleCount) }).map(
                      (_, index) => (
                        <span
                          key={index}
                          style={{
                            left: `${12 + ((index * 19) % 76)}%`,
                            top: `${14 + ((index * 31) % 70)}%`,
                          }}
                        />
                      ),
                    )}
                  </div>
                </a>
                <div className="project-title-row">
                  <a href={`/projects/${project.id}`}>
                    <h2>{project.title}</h2>
                  </a>
                  <div className="card-menu">
                    <button
                      className="icon-button"
                      onClick={() =>
                        setMenuId(menuId === project.id ? null : project.id)
                      }
                      aria-label={`${project.title} 메뉴`}
                    >
                      <Ellipsis size={19} />
                    </button>
                    {menuId === project.id && (
                      <div className="card-menu-popover">
                        <button onClick={() => duplicateProject(project.id)}>
                          <Copy size={14} /> 복제
                        </button>
                        <button
                          className="danger"
                          onClick={() => deleteProject(project.id)}
                        >
                          <Trash2 size={14} /> 삭제
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                <div className="project-meta">
                  <span>
                    <Users size={12} /> {project.peopleCount}명
                  </span>
                  <span>
                    <FolderOpen size={12} /> {project.sceneCount}장면
                  </span>
                  <span>{formatTime(project.durationMs)}</span>
                </div>
                <div className="project-meta">
                  <span>
                    <CalendarDays size={12} /> {formatDate(project.updatedAt)} 수정
                  </span>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <div>
              <FolderOpen size={38} strokeWidth={1.5} />
              <h2>첫 대형을 만들어보세요</h2>
              <p>인원만 정하면 바로 무대가 준비됩니다.</p>
            </div>
          </div>
        )}
      </main>
      {createOpen && (
        <div className="modal-backdrop" onMouseDown={() => setCreateOpen(false)}>
          <form
            className="modal"
            onSubmit={createProject}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <h2>새 프로젝트</h2>
            <p className="muted">공연 이름과 시작 인원을 설정하세요.</p>
            <div className="auth-form">
              <div className="field">
                <label htmlFor="project-title">프로젝트 이름</label>
                <input
                  className="input"
                  id="project-title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  autoFocus
                  maxLength={120}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="people-count">인원</label>
                <input
                  className="input"
                  id="people-count"
                  type="number"
                  value={peopleCount}
                  onChange={(event) => setPeopleCount(Number(event.target.value))}
                  min={1}
                  max={60}
                  required
                />
              </div>
              {error && <p className="error-text">{error}</p>}
            </div>
            <div className="modal-actions">
              <button
                className="button"
                type="button"
                onClick={() => setCreateOpen(false)}
              >
                취소
              </button>
              <button className="button primary" disabled={loading}>
                {loading ? "만드는 중…" : "만들기"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
