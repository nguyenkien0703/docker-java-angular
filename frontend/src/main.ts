import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient } from '@angular/common/http';
import { Component, signal, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';

interface Todo {
  id: number;
  title: string;
  completed: boolean;
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div style="max-width:480px;margin:40px auto;font-family:sans-serif">
      <h1>Todo List</h1>

      <form (ngSubmit)="add()" style="display:flex;gap:8px;margin-bottom:16px">
        <input
          [(ngModel)]="newTitle"
          name="newTitle"
          placeholder="Việc cần làm..."
          style="flex:1;padding:8px"
        />
        <button type="submit" style="padding:8px 16px">Thêm</button>
      </form>

      @if (todos().length === 0) {
        <p style="color:#888">Chưa có todo nào.</p>
      }

      <ul style="list-style:none;padding:0">
        @for (t of todos(); track t.id) {
          <li style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #eee">
            <input
              type="checkbox"
              [checked]="t.completed"
              (change)="toggle(t)"
            />
            <span [style.textDecoration]="t.completed ? 'line-through' : 'none'" style="flex:1">
              {{ t.title }}
            </span>
            <button (click)="remove(t)" style="color:red">Xóa</button>
          </li>
        }
      </ul>
    </div>
  `,
})
export class AppComponent implements OnInit {
  private http = inject(HttpClient);
  private api = '/api/todos';

  todos = signal<Todo[]>([]);
  newTitle = '';

  ngOnInit() {
    this.load();
  }

  load() {
    this.http.get<Todo[]>(this.api).subscribe((res) => this.todos.set(res));
  }

  add() {
    const title = this.newTitle.trim();
    if (!title) return;
    this.http
      .post<Todo>(this.api, { title, completed: false })
      .subscribe(() => {
        this.newTitle = '';
        this.load();
      });
  }

  toggle(t: Todo) {
    this.http
      .put<Todo>(`${this.api}/${t.id}`, { ...t, completed: !t.completed })
      .subscribe(() => this.load());
  }

  remove(t: Todo) {
    this.http.delete(`${this.api}/${t.id}`).subscribe(() => this.load());
  }
}

bootstrapApplication(AppComponent, {
  providers: [provideHttpClient()],
});
