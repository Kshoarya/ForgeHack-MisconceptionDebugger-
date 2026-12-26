"""Mistakes we can recognise from the result and the code, without a pattern ID.

find_rule(case) returns {"name", "belief", "explanation"} or None. The first rule that fits wins,
so specific rules come before general ones. Student code is only read here, never run.

For crashes, case["actual"] must look like "IndexError: list index out of range".
"""
import ast
import re

LOOPS = (ast.For, ast.While)
CHANGES = "append|sort|reverse|remove|extend|insert"


class Facts:
    """Everything the rules need to know about one failing case."""

    def __init__(self, case):
        self.problem = case.get("problem_id", "")
        self.actual, self.expected = case["actual"].strip(), case["expected"].strip()
        self.crash = bool(re.match(r"\w+(Error|Exception)\b", self.actual))
        self.fn_name, self.args = self._read_call(case["call"])
        self.code, self.tree = self._failing_function(case["code"])
        # the list or tuple given to the function
        self.data = next((a for a in self.args if isinstance(a, (list, tuple))), None)
        self.empty = self.data is not None and len(self.data) == 0
        self.got, self.want = self._value(self.actual), self._value(self.expected)
        self.name = ""  # filled in by a rule, and used as {name} in its text

    @staticmethod
    def _value(text):
        try:
            return ast.literal_eval(text)
        except (ValueError, SyntaxError):
            return None

    def _read_call(self, call):
        try:
            node = ast.parse(call.strip(), mode="eval").body
            return node.func.id, [self._value(ast.unparse(a)) for a in node.args]
        except (SyntaxError, AttributeError):
            return "", []

    def _failing_function(self, code):
        """Only the function that was called, tidied so spacing and comments do not matter."""
        try:
            tree = ast.parse(code)
        except (SyntaxError, ValueError):
            return code, None
        found = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == self.fn_name]
        node = found[-1] if found else tree
        if len(node.body) > 1:  # notes written as strings are not code
            node.body = [n for n in node.body if not (isinstance(n, ast.Expr) and isinstance(n.value, ast.Constant))] or [ast.Pass()]
        return ast.unparse(node), node

    def has(self, pattern):
        match = re.search(pattern, self.code, re.M)
        if match and "name" in match.re.groupindex and match["name"]:
            self.name = match["name"]
        return bool(match)

    def error(self, pattern):
        match = re.search(pattern, self.actual) if self.crash else None
        if match and "name" in match.re.groupindex:
            self.name = match["name"]
        return bool(match)

    def nodes(self, kinds):
        return [n for n in ast.walk(self.tree) if isinstance(n, kinds)] if self.tree else []

    # ---- questions about the code ----
    def unfinished(self):
        body = getattr(self.tree, "body", [])
        return isinstance(self.tree, ast.FunctionDef) and all(
            isinstance(n, ast.Pass) or (isinstance(n, ast.Return) and n.value is None) for n in body)

    def returns_nothing_on_purpose(self):
        return self.has(r"\breturn( None)?$|= None$")

    def always_returns_in_loop(self):
        def leaves(block):
            return any(isinstance(n, ast.Return) or (isinstance(n, ast.If) and n.orelse and leaves(n.body) and leaves(n.orelse)) for n in block)
        return any(leaves(loop.body) for loop in self.nodes(LOOPS))

    def else_returns_false_in_loop(self):
        return any(isinstance(n, ast.If) and any(isinstance(r, ast.Return) and isinstance(r.value, ast.Constant) and r.value.value is False for r in n.orelse)
                   for loop in self.nodes(LOOPS) for n in ast.walk(loop))

    def shrinks_list_in_range_loop(self):
        for loop in self.nodes(ast.For):
            if isinstance(loop.iter, ast.Call) and getattr(loop.iter.func, "id", "") == "range":
                for n in ast.walk(loop):
                    if isinstance(n, ast.Delete) or (isinstance(n, ast.Call) and getattr(n.func, "attr", "") in ("pop", "remove")):
                        return True
        return False

    def uses_loop_variable_after_loop(self):
        """for i in lst: ...   then   lst.remove(i)"""
        for parent in self.nodes((ast.FunctionDef, ast.While, ast.For, ast.If)):
            for block in (parent.body, getattr(parent, "orelse", [])):
                for place, loop in enumerate(block):
                    if not (isinstance(loop, ast.For) and isinstance(loop.target, ast.Name)):
                        continue
                    name = loop.target.id
                    for later in block[place + 1:]:
                        if isinstance(later, LOOPS):
                            break
                        for call in ast.walk(later):
                            if (isinstance(call, ast.Call) and isinstance(call.func, ast.Attribute) and call.func.attr in ("remove", "append", "pop")
                                    and any(isinstance(a, ast.Name) and a.id == name for a in call.args)):
                                self.name = name
                                return True
        return False


# ---- small helpers for single problems ----
def search_args(f):
    ok = f.problem == "question_1" and len(f.args) == 2 and f.data is not None and isinstance(f.args[0], (int, float))
    return (f.args[0], f.data) if ok else (None, None)


def x_beats_all(f):
    x, seq = search_args(f)
    return bool(seq) and x > max(seq)


def after_equal(f):
    x, seq = search_args(f)
    return bool(seq) and x in seq and type(f.got) is int and f.got == f.want + seq.count(x)


def off_by(f, amount):
    return type(f.got) is int and type(f.want) is int and f.got - f.want == amount


def keep_last(items):
    return [v for i, v in enumerate(items) if v not in items[i + 1:]]


def is_q(f, number, *checks):
    return f.problem == f"question_{number}" and isinstance(f.data, (list, tuple)) and all(checks)


def keeps_repeats(f):
    return is_q(f, 3) and f.got != f.want and f.got == list(f.data)


def by_age(f, reverse):
    try:
        return sorted(f.data, key=lambda p: p[1], reverse=reverse)
    except (TypeError, IndexError):
        return None


def missing_from_birthdays(f):
    return is_q(f, 2, f.fn_name in ("unique_day", "unique_month"), len(f.args) == 2) and all(f.args[0] not in b for b in f.data)


END_LOOP = "A return ends the whole function at once, so your loop stopped on its first time round."
T = "Were you thinking that "

# (name, test, belief, explanation)
RULES = [
    ("unfinished", lambda f: f.actual == "None" and f.unfinished(),
     "this function was already finished?", "It has no steps in it yet, so Python gave back None."),

    # ---- names and values that do not exist ----
    ("unknown-name", lambda f: f.error(r"^NameError: name '(?P<name>\w+)' is not defined"),
     "the name {name} already existed?", "When this line ran, Python could not find anything called {name}."),
    ("shadowed-x", lambda f: f.problem == "question_1" and not f.crash and f.has(r"for (x|\w+, x|\(\w+, x\)) in "),
     "x would still hold the number you were given?", "Your loop stores each item in x, so the number you were given is lost."),

    # ---- empty input ----
    ("or-empty-list", lambda f: f.empty and f.data == [] and f.has(r"^    if seq == \(\) or \[\]:"),
     "this check covers both () and []?", "Python reads it as two separate parts. Only () is compared with your input, and [] on its own always counts as False."),
    ("or-empty-tuple", lambda f: f.empty and f.data == () and f.has(r"^    if seq == \[\] or \(\):"),
     "this check covers both [] and ()?", "Python reads it as two separate parts. Only [] is compared with your input, and () on its own always counts as False."),
    ("list-vs-tuple-empty", lambda f: f.empty and f.problem == "question_1" and (
        (f.data == [] and f.has(r"seq == \(\)") and not f.has(r"== \[\]|len\(seq\) == 0|not seq"))
        or (f.data == () and f.has(r"^    if seq == \[\]") and not f.has(r"== \(\)|len\(seq\) == 0|not seq"))),
     "() and [] are equal because both are empty?", "They are different types, so Python says they are not equal. Your check for one did not catch the other."),
    ("loop-never-ran-variable", lambda f: f.empty and f.error(r"^UnboundLocalError: .*?variable '(?P<name>\w+)'") and f.nodes(LOOPS),
     "the loop would always run at least once?", "This input is empty, so the loop never ran and {name} never got a value."),
    ("empty-index", lambda f: f.empty and f.error(r"^IndexError"),
     "there is always at least one item to look at?", "This input is empty, so there is no item at the position your code asked for."),
    ("loop-never-ran-none", lambda f: f.empty and f.actual == "None" and f.nodes(LOOPS) and f.has(r"\breturn \S") and not f.returns_nothing_on_purpose(),
     "the loop would always run at least once?", "This input is empty, so the loop never ran and your function ended without giving back a value."),

    # ---- methods that change the list and give back None ----
    ("return-none-method", lambda f: f.actual == "None" and f.has(r"return [\w.]*\.(?P<name>" + CHANGES + r")\("),
     "{name}() gives back the changed list?", "{name}() changes the list itself and gives back None, so your function returned None."),
    ("assign-none-method", lambda f: (f.actual == "None" or f.error("NoneType")) and f.has(r"^\s*(\w+) = \1\.(?P<name>" + CHANGES + r")\("),
     "{name}() gives back the changed list?", "{name}() changes the list itself and gives back None, so your variable became None."),
    ("chain-none-method", lambda f: f.error("NoneType") and f.has(r"\.(?P<name>" + CHANGES + r")\([^()\n]*\)\.\w+"),
     "{name}() gives back the changed list?", "{name}() changes the list itself and gives back None, so there was nothing for the next step to work on."),
    ("print-not-return", lambda f: f.actual == "None" and (f.has(r"return print\(") or (f.has(r"\bprint\(") and not f.has(r"\breturn\b"))),
     "print() gives the answer back to whoever called the function?", "print() only shows a value on the screen. Your function itself gave back None."),
    ("no-return", lambda f: f.actual == "None" and not f.has(r"\breturn\b"),
     "the function gives back its answer by itself?", "Your function reached its end without giving back a value, so Python used None."),

    # ---- brackets ----
    ("square-bracket-call", lambda f: f.error(r"method' object is not subscriptable") and f.has(r"\.\w+\["),
     "square brackets run a method?", "Square brackets look something up by position. They do not run a method."),
    ("no-brackets", lambda f: not f.error("NoneType") and f.has(r"\.(?P<name>reverse|sort|pop|copy)$"),
     "writing {name} is enough to run it?", "Without brackets after it, Python only names {name} and does not run it."),
    ("sorted-ignored", lambda f: f.has(r"^\s*sorted\(.*\)$"),
     "sorted() changes the list itself?", "sorted() makes a new list and leaves the old one as it was. Your code did not use the new one."),

    # ---- wrong kind of value ----
    ("list-is-a-type", lambda f: f.error(r"'type' object is not iterable") and f.has(r" in list\b"),
     "list is the name of your input?", "list is Python's own name for the list type, so your loop was not looking at your input."),
    ("plus-equals-item", lambda f: f.error(r"'int' object is not iterable") and f.has(r"^\s*\w+ \+= \w+$"),
     "+= can add a single item to a list?", "With a list, += expects a group of items to add. A single number is not a group."),
    ("plus-item", lambda f: f.error(r"can only concatenate (?P<name>list|tuple) \(not \"(int|str)\"\)"),
     "+ can join a {name} and a single item?", "+ joins a {name} with another {name}. A single value is not a {name}."),
    ("plus-mixed", lambda f: f.error(r"can only concatenate (list \(not \"tuple\"|tuple \(not \"list\")"),
     "+ can join a list and a tuple?", "+ only joins two values of the same type, and here one side is a list and the other is a tuple."),
    ("tuple-is-fixed", lambda f: f.error(r"'tuple' object (does not support item assignment|has no attribute '(append|remove|insert|sort|pop|extend)')"),
     "a tuple can be changed after it is made?", "This value is a tuple, and Python does not allow the items inside a tuple to be changed."),
    ("range-of-list", lambda f: f.error(r"'(list|tuple)' object cannot be interpreted as an integer") and f.has(r"range\((lst|seq)\)"),
     "range() can take the whole list?", "range() needs a whole number, but it was given all the items."),
    ("sort-positional", lambda f: f.error(r"sort\(\) takes no positional arguments"),
     "sort() knows what to do with a function placed straight in its brackets?", "sort() does not accept a value there without being told what it is for."),
    ("age-vs-pair", lambda f: f.problem == "question_4" and f.error(r"not supported between instances of '(int' and 'tuple|tuple' and 'int)'"),
     "both sides of this comparison are ages?", "One side is a number and the other is a whole (gender, age) pair, so Python cannot compare them."),
    ("remove-age", lambda f: f.problem == "question_4" and f.error(r"remove\(x\): x not in list") and f.has(r"(\w+) = \w+(\[\w+\])?\[1\]$[\s\S]*\.remove\(\1\)"),
     "this variable holds the whole person?", "remove() looks for an exact match. Here it was given only an age, but the list holds (gender, age) pairs."),
    ("number-is-not-pair", lambda f: f.problem == "question_5" and f.error(r"'int' object is not subscriptable") and f.has(r"\w\[1\]"),
     "each item in this list is a pair?", "Here each item is a single number, so there is nothing inside it at position 1."),

    # ---- positions ----
    ("moving-limit", lambda f: f.has(r"while len\((\w+)\) >=? len\(\1\) - k"),
     "len(lst) - k keeps the value it had at the start?", "Python works out len(lst) again every time round, so both sides get smaller together and the loop does not stop."),
    ("max-of-empty", lambda f: f.error(r"^ValueError: (max|min)\(\)"),
     "max() and min() also work when there are no items?", "They need at least one item, and there were none when your code called them."),
    ("pop-takes-position", lambda f: f.error(r"^IndexError: pop") and f.has(r"for (\w+) in lst:[\s\S]*\.pop\(\1\)|\.pop\((max\(|largest|biggest|highest|big\b)"),
     "pop() takes the item you want to remove?", "pop() expects a position, not an item. Your value was used as a position that does not exist."),
    ("item-as-position", lambda f: f.error(r"^IndexError") and f.has(r"for (\w+) in (seq|lst):[\s\S]*\b\2\[\1( [+-] 1)?\]"),
     "the loop variable holds a position?", "This loop gives you the items themselves, not their positions, so your code looked at a position that does not exist."),
    ("no-next-item", lambda f: f.error(r"^IndexError") and f.has(r"\w\[\w+ \+ 1\]"),
     "there is always another item after this one?", "At the last position there is no next item, so Python raised an error."),
    ("list-got-shorter", lambda f: f.error(r"^IndexError") and f.shrinks_list_in_range_loop() and not f.has(r"len\(\w+\) \+ 1"),
     "the loop would notice the list getting shorter?", "The loop's positions were fixed when it started. After items were removed, some of those positions no longer existed."),
    ("no-value-yet", lambda f: f.error(r"^UnboundLocalError: .*?variable '(?P<name>\w+)'"),
     "{name} would always have a value by this point?", "On this input, your code used {name} before anything was stored in it."),

    # ---- loops, all problems ----
    ("broken-swap", lambda f: not f.crash and f.has(r"^\s*(\S+) = (\S+)\n\s*\2 = \1$"),
     "these two lines swap the items?", "The first line replaces one of the values, so its old value is already gone when the second line runs."),
    ("list-is-used-up", lambda f: f.got == [] and f.want != [] and f.has(r"while lst:") and f.has(r"lst\.(remove|pop)\(") and f.has(r"return lst(\[:k\])?$"),
     "lst still has its items after the loop?", "Your loop removes every item from lst while it works. By the time you return, lst is empty."),
    ("stale-loop-variable", lambda f: f.problem in ("question_4", "question_5") and not f.crash and f.uses_loop_variable_after_loop(),
     "after the loop ends, {name} still points to the item you were searching for?", "After a for loop, {name} stays at the last place it reached. So your code used that one each time."),

    # ---- question 2: birthdays ----
    ("zero-is-unique", lambda f: missing_from_birthdays(f) and f.actual == "True" and f.has(r"> 1\b|<= 1\b|>= 2\b|< 2\b|== 2\b|return True$")
     and not f.has(r"^\s*if .* in \w+(\[.*\])?:\n\s*return False"),
     "anything that does not appear more than once must be unique?", "Here it does not appear at all, and your code still counted it as unique."),
    ("count-not-bool", lambda f: is_q(f, 2) and type(f.got) is int,
     "giving back the count also answers True or False?", "The task asks for True or False, but your code gave back a number."),
    ("month-is-first", lambda f: is_q(f, 2) and f.has(r"month == \w+(\[\w+\])?\[1\]|\[1\] == month"),
     "the month is the second item in each birthday?", "Each birthday is written as (month, day), so position 1 holds the day."),
    ("position-not-day", lambda f: is_q(f, 2) and not f.crash and f.has(r"for (\w+) in range\(.*\n\s*if .*unique_day\(\1, "),
     "the loop variable holds a day here?", "It comes from range(), so it is a position number like 0 or 1, not a day."),
    ("false-too-early", lambda f: is_q(f, 2) and f.actual == "False" and f.expected == "True" and len(f.data) > 1 and f.else_returns_false_in_loop(),
     "the loop would look at every birthday before returning False?", "A return ends the whole function at once. Your code returned False before it had looked at every birthday."),

    # ---- question 3: remove_extras ----
    ("set-order", lambda f: is_q(f, 3) and isinstance(f.got, list) and f.got != f.want and sorted(map(repr, f.got)) == sorted(map(repr, f.want)) and f.has(r"\bset\("),
     "set() keeps the items in the order they first appeared?", "A set removes duplicates but does not remember order, so the items can come back in a different order."),
    ("set-is-not-list", lambda f: is_q(f, 3) and isinstance(f.got, set),
     "a set counts as a list?", "A set is written with curly brackets and is a different type. The task asks for a list."),
    ("tuple-is-not-list", lambda f: f.problem in ("question_3", "question_4", "question_5") and isinstance(f.got, tuple) and list(f.got) == f.want,
     "a tuple counts as a list?", "A tuple is written with round brackets and is a different type. The task asks for a list."),
    ("checks-itself", lambda f: is_q(f, 3) and f.got == [] and f.has(r"for (\w+) in lst\b[^\n]*(:\n\s*)?if \1 not in lst\b(?!\[)"),
     "this check looks only at the items you have already kept?", "lst is the original list, so every item you loop over is already in it. The check was never true, so nothing was added."),
    ("drops-every-copy", lambda f: is_q(f, 3) and f.got != f.want and f.got == [v for v in f.data if f.data.count(v) == 1] and f.has(r"\.count\("),
     "a repeated item should be left out completely?", "Your code left out every copy of the repeated item, including the first one."),
    ("remove-takes-first", lambda f: is_q(f, 3) and f.got != f.want and f.got == keep_last(f.data) and f.has(r"\.remove\(") and not f.has("reverse"),
     "remove() takes out the later copy of an item?", "remove() takes out the first match it finds, so the first copy was removed and the later one stayed."),
    ("keeps-last", lambda f: is_q(f, 3) and f.got != f.want and f.got == keep_last(f.data) and not f.has("reverse|set\\("),
     "it does not matter which copy of an item is kept?", "Your code dropped the earlier copy and kept the later one, so the order changed."),

    ("returns-original", lambda f: keeps_repeats(f) and f.has(r"^    return lst$") and not f.has(r"\blst\.(remove|pop)\(|\bdel lst|^\s*lst\b.* = ")
     and f.has(r"\b(?!lst\b)(?P<name>\w+)(\.append\(| \+= \[)"),
     "building {name} also changes lst?", "They are two separate lists. Your code gave back lst, which still has every repeated item."),
    ("item-vs-whole-list", lambda f: keeps_repeats(f) and f.has(r"if (\w+) != (?P<name>\w+):\n\s*(?P=name)(\.append\(\1\)| \+= \[\1\])"),
     "!= compares an item with everything inside {name}?", "It compares the item with the whole list {name}. A single item is never equal to that list here, so every item was added."),
    ("whole-list-in-list", lambda f: keeps_repeats(f) and f.has(r"if lst not in (?P<name>\w+):"),
     "this check looks at one item at a time?", "It asks if the whole list lst is inside {name}. It never is here, so every item was added."),
    ("fresh-list-each-call", lambda f: keeps_repeats(f) and f.has(r"\bremove_extras\(lst\[1:\]\)") and f.has(r"^    (?P<name>\w+) = (\[\]|list\(\))$"),
     "{name} remembers its items from one call to the next?", "Each time the function calls itself, {name} starts again as an empty list, so it never knows what came before."),
    ("repeats-kept", lambda f: keeps_repeats(f),
     "your code would leave out an item it had already seen?", "This input has a repeated item, and your code gave back every copy of it."),

    # ---- question 4: sort_age ----
    ("compares-pairs", lambda f: is_q(f, 4) and f.got != f.want and isinstance(f.got, list) and f.got == sorted(f.data, reverse=True) and not f.has(r"\[1\]|\[0\]|key="),
     "comparing two of these pairs compares their ages?", "Python compares pairs by their first item first, and here that is the gender."),
    ("sort-ascending", lambda f: is_q(f, 4) and f.got != f.want and f.got == by_age(f, False) and f.has(r"key=") and not f.has(r"reverse|-\w+\[1\]"),
     "this sort puts the biggest age first?", "Your sort goes from smallest to largest, so the youngest person ends up at the front."),
    ("youngest-first", lambda f: is_q(f, 4) and f.got != f.want and f.got == by_age(f, False)
     and f.has(r"if \w+(\[\w+\]){0,2}\[1\] < (\w+(\[1\])?|\w+\[\w+\]\[1\]):|if lst\[(\w+)\]\[1\] > lst\[\4 \+ 1\]\[1\]") and not f.has(r"reverse|if (\w+)\[1\] < \w+\[1\]:\n\s*\1 = "),
     "the youngest person should come first?", "Your code puts smaller ages before bigger ones, so the youngest person ends up at the front."),

    # ---- question 5: top_k ----
    ("adds-before-checking", lambda f: is_q(f, 5) and 0 in f.args and f.has(r"(append\(.*|\+= .*)\n\s*if len\(\w+\) == k:\n\s*(break|return)"),
     "the loop would stop before adding anything when k is 0?", "Your code adds an item first and checks the length after. With k = 0 the length was already past 0 at the first check."),
    ("one-too-many", lambda f: is_q(f, 5) and isinstance(f.got, list) and len(f.got) == len(f.want) + 1 and f.has(r"<= k\b|range\(k \+ 1\)|while k >= 0"),
     "this loop runs exactly k times?", "Your loop ran one more time than k, so it added one item too many."),
    ("slice-one-too-many", lambda f: is_q(f, 5) and isinstance(f.got, list) and len(f.got) == len(f.want) + 1 and f.has(r"\[0?:k \+ 1\]"),
     "a slice has to end at k+1 to give you k items?", "A slice stops just before its end number, so yours took one item too many."),
    ("fixed-k", lambda f: is_q(f, 5) and f.has(r"return \w+\[0?:\d+\]"),
     "k is always the same number?", "Your code uses a fixed number for how many items to return, whatever k is."),
    ("max-does-not-remove", lambda f: is_q(f, 5) and isinstance(f.got, list) and len(f.got) > 1 and len(set(map(repr, f.got))) == 1 and not f.has(r"\.remove\(|\.pop\(|\bdel "),
     "max() takes the item out of the list?", "max() only looks at the list, so it found the same biggest item every time."),

    # ---- question 1: search ----
    ("x-bigger-than-all", lambda f: x_beats_all(f) and f.actual == "None" and not f.returns_nothing_on_purpose(),
     "your code always finds a place for x?", "Here x is bigger than every item, and your function ended without giving back a position."),
    ("equal-goes-after", lambda f: after_equal(f) and f.has(r"\bx < |\bx >= |> x\b|<= x\b"),
     "a number equal to an item should go after it?", "Here x is equal to an item, and your code put it after that item."),
    ("length-plus-one", lambda f: bool(search_args(f)[1]) and f.got == len(f.data) + 1 and f.has(r"len\(seq\) \+ 1|\bl \+ 1"),
     "the place after the last item is the length plus one?", "Positions start at 0, so the number your code gave back is too far along."),
    ("one-before", lambda f: bool(search_args(f)[1]) and off_by(f, -1) and f.has(r"(return|=) (seq\.index\(\w+\)|i|count|counter) - 1$"),
     "x goes one position before the item it should sit in front of?", "x takes over that item's position and the item moves along, so your answer is one too small."),
    ("i-stops-at-last", lambda f: x_beats_all(f) and off_by(f, -1) and f.has(r"for i(, \w+)? in ") and f.has(r"^    return i\s*\Z"),
     "i moves past the last item when the loop finishes?", "After a for loop, i stays at the last position it reached, which here is the last item."),

    # ---- general loop and None rules, last because they fit many programs ----
    ("return-in-loop", lambda f: not f.crash and f.data is not None and len(f.data) > 1 and f.always_returns_in_loop(),
     "the loop would keep going after this return?", END_LOOP),
    ("no-check-was-true", lambda f: f.actual == "None" and not f.empty and f.has(r"\breturn \S") and not f.returns_nothing_on_purpose() and len(f.nodes(ast.FunctionDef)) == 1,
     "one of your checks would always lead to a return?", "On this input your function reached its end without giving back a value, so Python used None."),
]


def find_rule(case):
    facts = Facts(case)
    for name, test, belief, explanation in RULES:
        facts.name = ""
        try:
            fits = test(facts)
        except (TypeError, ValueError, IndexError, AttributeError, RecursionError):
            fits = False  # an odd value must never break the app
        if fits:
            return {"name": name, "belief": T + belief.replace("{name}", facts.name),
                    "explanation": explanation.replace("{name}", facts.name)}
    return None
