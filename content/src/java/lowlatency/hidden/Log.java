package lowlatency.hidden;

/** A logger of the usual shape: it looks at its level only after the caller built the arguments. */
final class Log {
    private boolean debugOn;
    private long lines;

    void level(boolean debug) {
        debugOn = debug;
    }

    boolean isDebug() {
        return debugOn;
    }

    void debug(String text, Object... args) {
        if (debugOn) {
            lines += 1 + args.length;
        }
    }

    long lines() {
        return lines;
    }
}
