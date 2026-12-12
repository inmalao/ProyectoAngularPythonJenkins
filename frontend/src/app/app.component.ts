import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Tarea, TareasService } from './tareas.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FormsModule],
  template: `
    <main>
      <h1>Tareas del despliegue</h1>
      <p class="sub">Angular en srv-angular, Flask en srv-python · Trigger E11.</p>

      <form (submit)="anadir(); $event.preventDefault()">
        <input name="nueva" [(ngModel)]="nueva" placeholder="Escribe una tarea" aria-label="Nueva tarea">
        <button type="submit">Añadir tarea</button>
      </form>

      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }

      <ul>
        @for (t of tareas(); track t.id) {
          <li [class.hecha]="t.completada">
            <label>
              <input type="checkbox" [checked]="t.completada" (change)="alternar(t)">
              <span>{{ t.titulo }}</span>
            </label>
            <button type="button" class="borrar" (click)="borrar(t.id)" [attr.aria-label]="'Borrar ' + t.titulo">Borrar</button>
          </li>
        } @empty {
          <li class="vacio">No hay tareas. Añade la primera arriba.</li>
        }
      </ul>
    </main>
  `,
  styles: `
    main { max-width: 34rem; margin: 3rem auto; padding: 0 1.25rem; }
    h1 { font-size: 1.9rem; margin: 0; letter-spacing: -0.02em; }
    .sub { color: var(--apagado); margin: .25rem 0 1.5rem; }
    form { display: flex; gap: .5rem; margin-bottom: 1rem; }
    input[name=nueva] {
      flex: 1; padding: .6rem .75rem; border: 1px solid var(--linea);
      border-radius: 6px; font: inherit; background: #fff;
    }
    button {
      font: inherit; padding: .6rem 1rem; border: 0; border-radius: 6px;
      background: var(--acento); color: #fff; cursor: pointer;
    }
    button:focus-visible, input:focus-visible { outline: 2px solid var(--acento); outline-offset: 2px; }
    ul { list-style: none; padding: 0; margin: 0; border-top: 1px solid var(--linea); }
    li { display: flex; justify-content: space-between; align-items: center; padding: .7rem 0; border-bottom: 1px solid var(--linea); }
    li label { display: flex; gap: .6rem; align-items: center; cursor: pointer; }
    li.hecha span { text-decoration: line-through; color: var(--apagado); }
    li.vacio { color: var(--apagado); }
    .borrar { background: transparent; color: var(--error); padding: .3rem .6rem; }
    .error { color: var(--error); }
  `,
})
export class AppComponent implements OnInit {
  private servicio = inject(TareasService);

  tareas = signal<Tarea[]>([]);
  error = signal('');
  nueva = '';

  ngOnInit() {
    this.cargar();
  }

  cargar() {
    this.servicio.listar().subscribe({
      next: (t) => { this.tareas.set(t); this.error.set(''); },
      error: () => this.error.set('No se pudo conectar con la API. Comprueba que srv-python está en marcha.'),
    });
  }

  anadir() {
    const titulo = this.nueva.trim();
    if (!titulo) return;
    this.servicio.crear(titulo).subscribe(() => { this.nueva = ''; this.cargar(); });
  }

  alternar(t: Tarea) {
    this.servicio.alternar(t).subscribe(() => this.cargar());
  }

  borrar(id: number) {
    this.servicio.borrar(id).subscribe(() => this.cargar());
  }
}
