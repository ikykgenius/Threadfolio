const p = (...children) => ({ tag: "p", children });
export function sample() {
  return {
    title: "Counting leaf nodes in Java",
    url: "",
    created: "2026-01-15T10:15:00Z",
    updated: "2026-01-15T10:19:00Z",
    messages: [
      {
        id: "s1",
        role: "user",
        author: "",
        time: "2026-01-15T10:15:00Z",
        nodes: [p("How do I count the leaf nodes in a binary tree?")],
      },
      {
        id: "s2",
        role: "assistant",
        author: "",
        time: "2026-01-15T10:16:00Z",
        nodes: [
          p(
            "A leaf is a node with no children. Count one when you reach a leaf. For an internal node, add the counts from its two subtrees.",
          ),
          {
            tag: "pre",
            lang: "java",
            text: "int countLeaves(Node root) {\n    if (root == null) return 0;\n    if (root.left == null && root.right == null) return 1;\n    return countLeaves(root.left) + countLeaves(root.right);\n}",
          },
          p({ tag: "strong", children: ["Time complexity"] }, " is O(n). Each node is visited once."),
        ],
      },
      {
        id: "s3",
        role: "user",
        author: "",
        time: "2026-01-15T10:18:00Z",
        nodes: [p("What happens if a node has just one child?")],
      },
      {
        id: "s4",
        role: "assistant",
        author: "",
        time: "2026-01-15T10:19:00Z",
        nodes: [
          p("The missing subtree contributes zero. Follow the existing child until you reach a leaf."),
          {
            tag: "table",
            children: [
              {
                tag: "tr",
                children: ["Children", "Leaves contributed by this node"].map((x) => ({
                  tag: "th",
                  children: [x],
                })),
              },
              ...[
                ["None", "1"],
                ["One or two", "0; count the leaves beneath it"],
              ].map((row) => ({ tag: "tr", children: row.map((x) => ({ tag: "td", children: [x] })) })),
            ],
          },
        ],
      },
    ],
  };
}
