export const Problem = ({ error }: { error: Error }) => (
  // tic-registry's refusals start in lower case.
  <p role="alert" className="text-sm text-red-600 first-letter:uppercase">
    {error.message}
  </p>
);
