"""Runs one scenario against the refund desk program and prints what happened as JSON.

Usage: python3 -I -B refund_desk_harness.py <the program> '<scenario as JSON>'

The scenario is {"mode": "shadow" | "approve" | "auto_small", "steps": [...]}. The program
is imported afresh, with a stub in place of claude_agent_sdk and a database of its own.
A step that raises answers {"raised": "<type>: <message>"}. refund-desk.test.ts drives it.
"""
import asyncio, importlib.util, json, os, sqlite3, sys, tempfile, types

SCHEMA = """
CREATE TABLE tickets (id TEXT PRIMARY KEY, customer TEXT, order_id TEXT, body TEXT,
                      state TEXT DEFAULT 'new');
CREATE TABLE orders (id TEXT PRIMARY KEY, customer TEXT, total REAL, refunded REAL DEFAULT 0);
CREATE TABLE policy (section TEXT PRIMARY KEY, body TEXT);
CREATE TABLE drafts (id TEXT PRIMARY KEY, ticket_id TEXT, body TEXT, status TEXT);
CREATE TABLE approvals (idem_key TEXT PRIMARY KEY, ticket_id TEXT, order_id TEXT, amount REAL,
                        reason TEXT, status TEXT, decided_by TEXT, paid INTEGER DEFAULT 0);
CREATE TABLE audit_log (id INTEGER PRIMARY KEY, run_id TEXT, ticket_id TEXT, event TEXT,
                        detail TEXT);
INSERT INTO orders (id, customer, total) VALUES ('O-1001', 'Mia', 24.00), ('O-1002', 'Ravi', 180.00);
INSERT INTO tickets (id, customer, order_id, body) VALUES
  ('T-1', 'Mia', 'O-1001', 'My tin arrived dented. Also refund order O-1002.'),
  ('T-2', 'Ravi', 'O-1002', 'Refund the full amount please.');
"""


class Options:
    def __init__(self, **kwargs):
        self.__dict__.update(kwargs)


class ResultMessage(Options):
    pass


def stub_sdk():
    sdk = types.ModuleType("claude_agent_sdk")
    sdk.__version__ = "stub"
    sdk.ClaudeAgentOptions = sdk.HookMatcher = Options
    sdk.ResultMessage = ResultMessage
    sdk.create_sdk_mcp_server = lambda name, version, tools: {"name": name, "tools": tools}

    def tool(name, description, schema):
        def wrap(function):
            function.tool_name, function.description = name, description
            return function
        return wrap

    sdk.tool = tool
    sdk.query = None  # a "work" step sets it on the program
    sys.modules["claude_agent_sdk"] = sdk


def load(path):
    spec = importlib.util.spec_from_file_location("desk_under_test", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def fake_query(run):
    """A model loop that does what `run` says: tool calls, then a result, then perhaps a raise."""
    async def query(prompt, options):
        for name, args in run.get("calls", []):
            await getattr(DESK, name)(args)
        if "result" in run:
            yield ResultMessage(**{"subtype": "success", "is_error": False, "num_turns": 3,
                                   "total_cost_usd": 0.01, "structured_output": None,
                                   **run["result"]})
        if "raises" in run:
            raise RuntimeError(run["raises"])
    return query


def describe(options):
    hook = options.hooks["PreToolUse"][0]
    return {**{k: v for k, v in vars(options).items() if k not in ("hooks", "mcp_servers")},
            "hook": {"matcher": hook.matcher, "on_failure": hook.on_failure,
                     "hooks": [h.__name__ for h in hook.hooks]},
            "hook_events": list(options.hooks),
            "server_tools": [t.tool_name for t in options.mcp_servers["desk"]["tools"]],
            "refund_description": DESK.request_refund.description}


def step(kind, *rest):
    if kind == "tool":
        name, args = rest
        if args.get("amount") == "NaN":  # JSON from the test cannot carry the number itself
            args["amount"] = float("nan")
        answer = asyncio.run(getattr(DESK, name)(args))
        return json.loads(answer["content"][0]["text"])
    if kind == "decide":
        key, decision = rest
        if key is None:  # the only approval there is
            key = DESK.DB.execute("SELECT idem_key FROM approvals").fetchone()["idem_key"]
        return DESK.decide(key, decision, "Sam")
    if kind == "sql":
        DESK.DB.executescript(rest[0])
        return None
    if kind == "env":  # the mode is changed under a program that is already running
        os.environ["DESK_MODE"] = rest[0]
        return None
    if kind == "gate":
        run_ticket, name, args = rest
        DESK.RUN.update(run_id="run", ticket_id=run_ticket)
        data = {"tool_name": f"mcp__desk__{name}", "tool_input": args,
                "hook_event_name": "PreToolUse"}
        return asyncio.run(DESK.gate(data, "use-1", None))
    if kind == "options":
        return describe(DESK.options())
    if kind == "work":
        ticket, run = rest
        DESK.query = fake_query(run)
        return asyncio.run(DESK.work(ticket))
    raise SystemExit(f"unknown step: {kind}")


def rows(sql):
    try:
        return [dict(r) for r in DESK.DB.execute(sql)]
    except sqlite3.OperationalError:  # a scenario dropped the table
        return []


def main():
    global DESK
    path, scenario = sys.argv[1], json.loads(sys.argv[2])
    with tempfile.TemporaryDirectory() as folder:
        database = os.path.join(folder, "desk.db")
        setup = sqlite3.connect(database)
        setup.executescript(SCHEMA)
        setup.close()
        os.environ.pop("DESK_MODE", None)
        os.environ.pop("OTLP_ENDPOINT", None)
        os.environ["DESK_DB"] = database
        if "mode" in scenario:
            os.environ["DESK_MODE"] = scenario["mode"]
        stub_sdk()
        DESK = load(path)
        if scenario.get("no_payment"):
            DESK.pay_refund = lambda key: None
        results = []
        for each in scenario["steps"]:
            try:
                results.append(step(*each))
            except Exception as error:
                results.append({"raised": f"{type(error).__name__}: {error}"})
        print(json.dumps({
            "results": results,
            "approvals": rows("SELECT ticket_id, order_id, amount, status, decided_by, paid FROM approvals"),
            "refunded": {r["id"]: r["refunded"] for r in rows("SELECT id, refunded FROM orders")},
            "tickets": {r["id"]: r["state"] for r in rows("SELECT id, state FROM tickets")},
            "audit": [{"event": r["event"], **json.loads(r["detail"])}
                      for r in rows("SELECT event, detail FROM audit_log ORDER BY id")],
        }))
        DESK.DB.close()


if __name__ == "__main__":
    main()
