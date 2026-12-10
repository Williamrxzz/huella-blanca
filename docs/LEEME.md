# Documentos de la entrega

> **Para la evaluación (11/12/2026).** El código que debe evaluarse es el del tag **`v1.1.6`**
> (el publicado en Vercel). Los documentos de esta carpeta son los últimos y están en `master`,
> unos commits después de ese tag: **solo se actualizaron PDFs, sin cambiar la aplicación**.
> Empezar por `Informe_Final_HuellaBlanca_v1.1.6.pdf` (el Informe Final, con la sección 5 de
> correcciones aplicadas tras la devolución); el Anexo G muestra las pantallas finales y el
> Anexo J lleva al final una nota con lo que se corrigió desde la evaluación original.

Actualización del 20/11/2026, versión final de la entrega (tag `entrega-final`).
El funcionamiento de la aplicación es el del cierre del backlog del 18/11/2026
(commit `ae275b2`, tag `sprint-5-entrega`); después solo se actualizaron documentos y se
ordenó el repositorio (lint sin errores, `.env.example`, metadatos de `package.json`), sin
cambios de comportamiento.

Todos los documentos de esta carpeta son **versiones vigentes** y reflejan el cierre
del backlog del 18/11/2026: 39 historias terminadas, 2 opcionales y 22 descartadas o
retiradas, cada una con su fundamento.

| Documento | Archivo |
|---|---|
| Historias de Usuario (v5) | `Historias_de_Usuario_HuellaBlanca_v5.pdf` |
| User Story Mapping (v4) | `User_Story_Mapping_HuellaBlanca_v4.pdf` |
| Product Backlog y Sprint Board (v5) | `Product_Backlog_Sprint_Board_v5.pdf` |
| Plan de Pruebas (v3) | `Plan_de_Pruebas_HuellaBlanca_v3.pdf` |
| Diseño de la Base de Datos (v4) | `Diseno_Base_Datos_HuellaBlanca_v4.pdf` |
| Modelo de datos (v3) | `Modelo_datos_HuellaBlanca_v3.pdf` |
| Entrega del Sprint 5 (versión final) | `Sprint5_Entrega_HuellaBlanca_final.pdf` |
| **Informe Final** (con la sección 5: correcciones tras la devolución) | `Informe_Final_HuellaBlanca_v1.1.6.pdf` |
| Anexo G — Diseño de Pantallas (pantallas de la v1.1.6) | `Anexo_G_Diseno_de_Pantallas_HuellaBlanca.pdf` |
| Anexo I — Checklist de Pruebas en Campo | `Anexo_I_Checklist_Pruebas_en_Campo_HuellaBlanca.pdf` |
| Anexo J — Evaluación Heurística (con nota de actualización v1.1.6) | `Anexo_J_Evaluacion_Heuristica_HuellaBlanca.pdf` |
| Informe de correcciones v1.1.6, versión corta en Markdown (devolución de la entrega final) | `Informe_Final_v1.1.md` |
| Entrega del Sprint 3 (26/10/2026) | `Entrega_Sprint_3_Huella_Blanca.pdf` |

La entrega del Sprint 3 es el documento de esa entrega; el estado final de cada historia
(por ejemplo PER03, que allí figura como parcial y se completó en el Sprint 5) está en
los documentos de la tabla.

## Versiones anteriores

Las versiones de septiembre de 2026 (Historias de Usuario v4, User Story Mapping v3,
Product Backlog v3, Diseño de la Base de Datos v3, Modelo de datos v2 y el plan de
pruebas en Markdown) **se quitaron de esta carpeta para que no se confundan** con las
vigentes. Siguen en el historial de git y se pueden ver, por ejemplo, con
`git show ae275b2:docs/Historias_de_Usuario_Huella_Blanca_v4.pdf`.

## Dónde mirar el resto

- Registro de cada decisión, con su commit y su prueba: `TRAZABILIDAD.md`.
- Contexto completo del proyecto y estado de cada sprint: `CLAUDE.md`.
- Esquema de la base, reproducible: `supabase/esquema/esquema.sql` (generado del
  catálogo de la base; las migraciones están en `supabase/migrations/`).
- Pruebas automáticas: `tests/README.md`.
