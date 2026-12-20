/**
 * The modal slot on "/": nothing. Without it, a soft navigation back to the
 * home page (the composer's redirect after Post) kept the slot's last
 * state, so the composer overlay stayed open over the new post.
 */
export default function NoModal() {
  return null;
}
