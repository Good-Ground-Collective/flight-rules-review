**Testing.** Look for tests that assert nothing, assert on mocks rather than behaviour, or pin the implementation so tightly that any refactor turns them red. Look for a new failure mode, branch or boundary condition with no test covering it, and for a changed behaviour whose existing tests were not updated.

For each changed behaviour, find the test that would fail if it broke. If there is none, that is the finding. A test the finding asks for is verified by reading it in the code, not by its run.
