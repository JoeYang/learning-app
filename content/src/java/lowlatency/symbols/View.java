package lowlatency.symbols;

/**
 * A window over ASCII bytes that reads as text, like the view of Agrona. Like that one, it defines
 * no equals and no hash code, so it is equal only to itself.
 */
final class View implements CharSequence {
    private byte[] bytes = new byte[0];
    private int from;
    private int length;

    View over(byte[] b, int offset, int count) {
        bytes = b;
        from = offset;
        length = count;
        return this;
    }

    @Override
    public int length() {
        return length;
    }

    @Override
    public char charAt(int i) {
        if (i < 0 || i >= length) {
            throw new StringIndexOutOfBoundsException("index " + i + ", length " + length);
        }
        return (char) (bytes[from + i] & 0xff);
    }

    @Override
    public CharSequence subSequence(int start, int end) {
        if (start < 0 || end > length || end < start) {
            throw new StringIndexOutOfBoundsException("part " + start + " to " + end);
        }
        return new View().over(bytes, from + start, end - start);
    }

    @Override
    public String toString() {
        return new StringBuilder(this).toString();
    }
}
