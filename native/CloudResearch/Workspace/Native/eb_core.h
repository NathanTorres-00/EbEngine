/* EB Engine 3.0 core — versioned C interface (DRAFT, not implemented).
 *
 * Purpose: the single boundary between the shared C++ core (project document, command system,
 * scene evaluation, caches, render jobs) and its clients: the Swift/AppKit app, the CLI, Python
 * bindings and automation agents. It mirrors the browser prototype's src/core API so the
 * prototype's tests can be ported as conformance tests.
 *
 * Rules: plain C99, opaque handles, UTF-8 strings, JSON for structured arguments and results
 * (stable while the schema is versioned), explicit ownership (eb_string_free), no exceptions
 * across the boundary, every call returns eb_status. The ABI is versioned: a client checks
 * eb_api_version() and refuses a major mismatch.
 */
#ifndef EB_CORE_H
#define EB_CORE_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define EB_API_VERSION_MAJOR 0
#define EB_API_VERSION_MINOR 1

typedef struct eb_core eb_core;       /* one engine instance (device, caches, job threads) */
typedef struct eb_project eb_project; /* one open project document with history */
typedef struct eb_view eb_view;       /* a render view bound to a surface (viewport, monitor, output) */
typedef struct eb_job eb_job;         /* a render or cache job */

typedef enum eb_status {
  EB_OK = 0,
  EB_ERR_INVALID_ARGUMENT = 1,
  EB_ERR_NOT_FOUND = 2,
  EB_ERR_COMMAND_FAILED = 3, /* command rolled back; message via eb_last_error */
  EB_ERR_VERSION = 4,        /* project or API version not supported */
  EB_ERR_IO = 5,
  EB_ERR_DEVICE = 6          /* Metal device unavailable or lost */
} eb_status;

typedef enum eb_render_mode { EB_MODE_REALTIME = 0, EB_MODE_HYBRID = 1, EB_MODE_PATH = 2 } eb_render_mode;

typedef struct eb_string { const char *utf8; size_t length; } eb_string; /* owned by the core */

typedef struct eb_rational_time { int64_t num; int64_t den; } eb_rational_time; /* exact time, e.g. frame/24 */

/* ---- lifetime and version ------------------------------------------------------------- */
uint32_t eb_api_version(void);                          /* (major << 16) | minor */
eb_status eb_core_create(const char *options_json, eb_core **out);
void eb_core_destroy(eb_core *core);
const char *eb_last_error(const eb_core *core);         /* valid until the next call on this core */
void eb_string_free(eb_core *core, eb_string s);

/* ---- projects (eb.project JSON, same schema as the browser prototype) ------------------ */
eb_status eb_project_new(eb_core *core, const char *template_id, eb_project **out);
eb_status eb_project_open(eb_core *core, const char *path, eb_project **out);  /* validates + migrates */
eb_status eb_project_import_eb2(eb_core *core, const char *path, eb_project **out, eb_string *report_json);
eb_status eb_project_save(eb_project *project, const char *path);
eb_status eb_project_snapshot_json(eb_project *project, eb_string *out);      /* full document */
void eb_project_close(eb_project *project);

/* ---- commands: the only way to edit ---------------------------------------------------- */
/* args_json is the command's argument object; result_json receives its return value.
 * merge_key (nullable) coalesces successive calls inside one interaction into one undo step. */
eb_status eb_command_run(eb_project *project, const char *command_id, const char *args_json,
                         const char *merge_key, eb_string *result_json);
eb_status eb_command_list(eb_project *project, eb_string *commands_json);    /* id, label, category, shortcut */
eb_status eb_interaction_begin(eb_project *project, const char *key);
eb_status eb_interaction_end(eb_project *project);
eb_status eb_undo(eb_project *project, eb_string *label);
eb_status eb_redo(eb_project *project, eb_string *label);
eb_status eb_history(eb_project *project, eb_string *entries_json);

/* change notification: called on the main thread with the dotted paths a command touched */
typedef void (*eb_change_fn)(void *user, const char *command_id, const char *paths_json, int reason);
eb_status eb_project_observe(eb_project *project, eb_change_fn fn, void *user);

/* ---- evaluation and dependencies -------------------------------------------------------- */
eb_status eb_evaluate_object(eb_project *project, const char *object_id, eb_rational_time t, eb_string *object_json);
eb_status eb_evaluate_camera(eb_project *project, const char *camera_id_or_null, eb_rational_time t, eb_string *view_json);
eb_status eb_dependency_report(eb_project *project, eb_string *report_json); /* key, status, hash, depends_on */
eb_status eb_cache_build(eb_project *project, const char *cache_key, eb_job **out);

/* ---- views (Metal surfaces owned by the client) ----------------------------------------- */
/* metal_layer is a CAMetalLayer* passed as void* to keep this header free of Objective-C. */
eb_status eb_view_create(eb_project *project, void *metal_layer, eb_render_mode mode, eb_view **out);
eb_status eb_view_set_camera(eb_view *view, const char *camera_id_or_null, const float free_view_matrix[16]);
eb_status eb_view_set_quality(eb_view *view, eb_render_mode mode, float resolution_scale);
eb_status eb_view_draw(eb_view *view, eb_rational_time t);
eb_status eb_view_pick(eb_view *view, float x, float y, eb_string *object_id);
eb_status eb_view_stats(eb_view *view, eb_string *stats_json); /* GPU ms per pass, memory, draw counts */
void eb_view_destroy(eb_view *view);

/* ---- render jobs ------------------------------------------------------------------------ */
eb_status eb_render_estimate(eb_project *project, const char *settings_json, eb_string *estimate_json);
eb_status eb_render_submit(eb_project *project, const char *job_json, eb_job **out);
eb_status eb_job_progress(eb_job *job, double *fraction, eb_string *status_json);
eb_status eb_job_cancel(eb_job *job);
eb_status eb_job_resume(eb_core *core, const char *checkpoint_path, eb_job **out);
void eb_job_release(eb_job *job);

#ifdef __cplusplus
}
#endif
#endif /* EB_CORE_H */
